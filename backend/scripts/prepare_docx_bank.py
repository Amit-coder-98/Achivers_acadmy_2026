"""Extract this academy's source DOCX bank into validated, traceable import files.

Uses OOXML text without executing embedded files. Originals remain unchanged.
This prepares data only; it does not write to the application database.
"""
import argparse
from collections import Counter, defaultdict
import csv
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.schemas import QuestionInput
from pydantic import ValidationError

W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
M = 'http://schemas.openxmlformats.org/officeDocument/2006/math'
NS = {'w': W, 'm': M}
FILES = {
    '100 GEOGRAPHY PRACTICE TEST.docx': ('geo', 'GEO', 'Geography', True),
    '100 MATHS AND INTELLIGENCE PRACTICE QUESTIONS.docx': ('mat', 'MAT', 'Reasoning and Mathematics', True),
    '100 SCIENCE -I PRACTICE TEST (1).docx': ('gs1', 'GS1', 'Physics and Chemistry', False),
    '100 INDIAN POLITY PRACTICE TEST.docx': ('pol', 'POL', 'Indian Constitution and Civics', False),
    '100 CURRENT AFFAIRS PRACTICE TEST.docx': ('ca', 'CA', 'Current Affairs 2026', False),
    '100 INDIAN ECONOMY PRACTICE TEST.docx': ('eco', 'ECO', 'Indian Economy', True),
    '100_HISTORY_PRACTICE TEST.docx': ('his', 'HIS', 'Indian History', True),
    '100 SCIENCE -II PRACTICE TEST (1).docx': ('gs2', 'GS2', 'Biology, Human Health and Hygiene', False),
    'MOCK TEST -I (1).docx': ('mock-01', None, 'Mock test I', False),
    'MOCK TEST -II (1).docx': ('mock-02', None, 'Mock test II', False),
}
FILE_ALIASES = {
    '100 SCIENCE -II PRACTICE TEST (1) (1).docx': '100 SCIENCE -II PRACTICE TEST (1).docx',
    '100 HISTORY PRACTICE TEST.docx': '100_HISTORY_PRACTICE TEST.docx',
    '100  INDIAN ECONOMY PRACTICE TEST.docx': '100 INDIAN ECONOMY PRACTICE TEST.docx',
}
OPTION = re.compile(r'^([A-D])[.)]\s*(.*)$')
ANSWER = re.compile(r'^(?:Correct\s+)?Answer\s*:\s*([A-D])(?=[\s.)]|$)(?:[.)])?\s*(.*)$', re.I)
EXPLANATION = re.compile(r'^(?:Rationale|Rational|Explanation(?:\s*\(English\))?)\s*:\s*(.*)$', re.I)
EXPLICIT_Q = re.compile(r'^Q\s*\.?\s*(\d+)\s*[.)]\s*(.+)$', re.I)
NUMBERED_Q = re.compile(r'^(\d+)\.\s*(.+)$')
CSV_FIELDS = ['subject', 'topic', 'question', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_option', 'explanation', 'source', 'reviewed']


def fingerprint(payload):
    fields = {key: payload[key] for key in ('subject', 'question', 'options', 'answer', 'explanation')}
    return hashlib.sha256(json.dumps(fields, sort_keys=True, ensure_ascii=False).encode('utf-8')).hexdigest()


def comparable(value):
    return ' '.join(unicodedata.normalize('NFKC', value).casefold().split()).rstrip(' .;')


def paragraphs_from_docx(data):
    with zipfile.ZipFile(io.BytesIO(data)) as document:
        xml = ET.fromstring(document.read('word/document.xml'))
        unsupported = {
            'drawings': len(xml.findall('.//w:drawing', NS)),
            'math_objects': len(xml.findall('.//m:oMath', NS)),
            'tracked_changes': len(xml.findall('.//w:del', NS)) + len(xml.findall('.//w:ins', NS)),
            'tables': len(xml.findall('.//w:tbl', NS)),
        }
        if any(unsupported.values()):
            raise ValueError('Visual review is required for non-text structures: ' + str(unsupported))
        paragraphs = []
        for index, paragraph in enumerate(xml.findall('.//w:body//w:p', NS), 1):
            text = []
            for item in paragraph.iter():
                if item.tag == '{' + W + '}t':
                    text.append(item.text or '')
                elif item.tag == '{' + W + '}tab':
                    text.append('\t')
                elif item.tag in ('{' + W + '}br', '{' + W + '}cr'):
                    text.append('\n')
            value = ''.join(text).strip()
            if value:
                paragraphs.append((index, value))
        return paragraphs


def heading(text):
    if re.match(r'^Section\b', text, re.I):
        topic = text.split(':', 1)[-1].strip()
        return ('section', None, re.sub(r'\s*\(Q\..*\)$', '', topic)[:100])
    if re.match(r'^\d+\.\s+.+[\u2013-]\s*\d+\s+QUESTIONS$', text, re.I):
        title = re.sub(r'^\d+\.\s*|\s*[\u2013-]\s*\d+\s+QUESTIONS$', '', text, flags=re.I).strip()
        upper = title.upper()
        for phrase, subject in [('CURRENT AFFAIRS', 'CA'), ('INDIAN HISTORY', 'HIS'), ('GEOGRAPHY', 'GEO'), ('INDIAN POLITY', 'POL'), ('INDIAN ECONOMY', 'ECO'), ('MATHEMATICS', 'MAT')]:
            if phrase in upper:
                return ('mock', subject, title)
        if upper == 'GENERAL SCIENCE':
            return ('mock', None, title)
        raise ValueError('Unrecognized mock subject heading: ' + title)
    if re.match(r'^(Physics|Chemistry|Biology|Human Health).*?[\u2013-]\s*\d+\s+questions$', text, re.I):
        subject = 'GS1' if text.startswith(('Physics', 'Chemistry')) else 'GS2'
        return ('subsection', subject, re.sub(r'\s*[\u2013-]\s*\d+\s+questions$', '', text, flags=re.I)[:100])
    return None


def question_start(paragraphs, offset, explicit):
    text = paragraphs[offset][1]
    match = EXPLICIT_Q.match(text) or (NUMBERED_Q.match(text) if not explicit else None)
    if not match:
        return None
    for _, next_text in paragraphs[offset + 1:offset + 10]:
        if OPTION.match(next_text):
            return (int(match[1]), match[2]) if next_text.startswith(('A.', 'A)')) else None
        if heading(next_text) or EXPLICIT_Q.match(next_text) or (NUMBERED_Q.match(next_text) and not explicit):
            return None
    return None


def parse_document(filename, data):
    test_key, subject, topic, explicit = FILES[FILE_ALIASES.get(filename, filename)]
    source_hash = hashlib.sha256(data).hexdigest()
    paragraphs = paragraphs_from_docx(data)
    records, issues, corrections = [], [], []
    current = None
    mode = 'question'

    def finish():
        nonlocal current
        if not current:
            return
        record = current
        current = None
        payload = {
            'subject': record['subject'], 'topic': record['topic'],
            'question': '\n'.join(record['stem']).strip(),
            'options': [' '.join(record['options'].get(letter, [])).strip() for letter in 'ABCD'],
            'answer': record.get('answer'), 'explanation': '\n'.join(record['explanation']).strip(),
            'source': f"{filename} #Q{record['number']:03d} [DOCX {source_hash[:12]}]", 'reviewed': False,
        }
        def change(field, old, new, reason, reference=None):
            corrections.append({'number': record['number'], 'field': field, 'original': old, 'draft': new, 'reason': reason, **({'reference': reference} if reference else {})})

        # These source defects are preserved in the correction log. Changes are
        # draft-only: no question is teacher-approved or published by this tool.
        duplicate_slot = 2 if test_key == 'mat' and record['number'] == 41 else 3 if test_key == 'mock-02' and record['number'] == 89 else None
        if duplicate_slot is not None:
            if payload['options'][duplicate_slot] != payload['options'][payload['answer']]:
                raise ValueError('The expected duplicate-option defect no longer matches the source.')
            old = payload['options'][duplicate_slot]
            payload['options'][duplicate_slot] = 'None of the above'
            change('option_' + 'abcd'[duplicate_slot], old, 'None of the above', 'Draft distractor repair: the source repeats the correct option in a non-key slot. Correct answer unchanged; teacher approval required.')
        series_drafts = {9: '3, 6, 9, 12, ?', 19: '5, 11, 23, 47, ?', 30: '1, 4, 9, 16, 25, ?', 39: '2, 6, 12, 20, 30, ?'}
        if test_key == 'mat' and record['number'] in series_drafts:
            if payload['question'] != 'Find the missing number:':
                raise ValueError('The expected missing-series defect no longer matches the source.')
            original = payload['question']
            payload['question'] += ' ' + series_drafts[record['number']]
            change('question', original, payload['question'], 'Proposed series supplied to complete an otherwise missing prompt, consistent with the source rationale and unchanged answer key. Teacher approval is required; this is not claimed as recovered source text.')
        if test_key == 'his' and record['number'] == 50 and not payload['explanation']:
            text = 'India gained independence from British rule on 15 August 1947. Independence Day is observed annually on 15 August.'
            payload['explanation'] = text
            change('explanation', '', text, 'The source provides the answer key but no rationale. Added a source-verified draft explanation for teacher approval.', 'https://www.rashtraparv.mod.gov.in/events/independence-day-2026')
        if test_key == 'eco':
            for position, option in enumerate(payload['options']):
                if ' / ' in option:
                    cleaned = option.split(' / ', 1)[0]
                    change('option_' + 'abcd'[position], option, cleaned, 'Removed a duplicated/truncated trailing notation fragment; retained the complete first English option.')
                    payload['options'][position] = cleaned
            stem = []
            for line in payload['question'].splitlines():
                cleaned = line.split(' / ', 1)[0] if re.search(r' / [A-Z]{2,}\s*$', line) else line
                if line in {'GDP', 'GNP', 'RBI', 'CRR', 'SLR', 'BOP', 'NDTL', 'NFIA', 'GST'} and len(record['stem']) > 1:
                    change('question', line, '', 'Removed a detached repeated acronym annotation from the question stem.')
                    continue
                if cleaned != line:
                    change('question', line, cleaned, 'Removed a detached repeated acronym annotation from a statement.')
                stem.append(cleaned)
            payload['question'] = '\n'.join(stem)
        if any(item['number'] == record['number'] for item in corrections):
            payload['source'] += ' [draft correction log]'
        try:
            validated = QuestionInput.model_validate(payload).model_dump()
            if len(record['options']) != 4:
                raise ValueError('Four option labels are required.')
            answer_text = comparable(record.get('answer_text', ''))
            option_text = comparable(validated['options'][validated['answer']])
            if answer_text and answer_text != option_text and not (len(answer_text) >= 20 and option_text.startswith(answer_text)):
                issues.append({'number': record['number'], 'type': 'answer_label_text_mismatch', 'answer_letter': 'ABCD'[validated['answer']]})
            records.append({'source_number': record['number'], 'paragraph': record['paragraph'], 'fingerprint': fingerprint(validated), 'payload': validated})
        except (ValidationError, ValueError) as error:
            fields = [list(item['loc']) for item in error.errors(include_input=False)] if isinstance(error, ValidationError) else []
            issues.append({'number': record['number'], 'type': 'invalid_question', 'fields': fields})

    for offset, (paragraph_index, text) in enumerate(paragraphs):
        section = heading(text)
        if section:
            finish()
            kind, mapped, section_topic = section
            if kind != 'section':
                subject = mapped
            topic = section_topic
            continue
        start = question_start(paragraphs, offset, explicit)
        if start:
            finish()
            number, stem = start
            current = {'number': number, 'paragraph': paragraph_index, 'subject': subject, 'topic': topic, 'stem': [stem], 'options': {}, 'explanation': []}
            mode = 'question'
            continue
        if current is None:
            continue
        if text.startswith('[') and text.endswith(']') and mode == 'question':
            current['topic'] = text[1:-1].strip()[:100]
        elif (match := OPTION.match(text)) and mode != 'explanation':
            if match[1] in current['options']:
                issues.append({'number': current['number'], 'type': 'repeated_option_label'})
            current['options'][match[1]] = [match[2]]
            mode = match[1]
        elif match := ANSWER.match(text):
            if 'answer' in current:
                issues.append({'number': current['number'], 'type': 'multiple_answer_keys'})
            current['answer'] = 'ABCD'.index(match[1].upper())
            current['answer_text'] = match[2].strip()
            mode = 'answer'
        elif match := EXPLANATION.match(text):
            current['explanation'].append(match[1])
            mode = 'explanation'
        elif mode == 'explanation':
            current['explanation'].append(text)
        elif mode in 'ABCD' and len(mode) == 1:
            current['options'][mode].append(text)
        elif mode == 'question':
            current['stem'].append(text)
        else:
            issues.append({'number': current['number'], 'type': 'unclassified_paragraph', 'paragraph': paragraph_index})
    finish()
    numbers = [record['source_number'] for record in records]
    if numbers != list(range(1, 101)):
        issues.append({'type': 'question_number_sequence', 'count': len(numbers), 'numbers': numbers})
    return {'filename': filename, 'sha256': source_hash, 'test_key': test_key, 'records': records, 'issues': issues, 'draft_corrections': corrections, 'by_subject': dict(Counter(record['payload']['subject'] for record in records))}


def prepare(archive_path, output):
    output.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive_path) as archive:
        if archive.testzip() is not None:
            raise ValueError('ZIP integrity check failed.')
        entries = [entry for entry in archive.infolist() if not entry.is_dir()]
        files = {FILE_ALIASES.get(entry.filename, entry.filename): entry for entry in entries}
        if len(files) != len(entries) or set(files) != set(FILES):
            raise ValueError('Unexpected, repeated or missing source files: ' + str(set(files) ^ set(FILES)))
        documents = []
        for canonical in FILES:
            filename = files[canonical].filename
            name = PurePosixPath(filename)
            if name.is_absolute() or '..' in name.parts:
                raise ValueError('Unsafe source filename.')
            document = parse_document(filename, archive.read(files[canonical]))
            documents.append(document)
            csv_path = output / (document['test_key'] + '.csv')
            with csv_path.open('w', encoding='utf-8-sig', newline='') as stream:
                writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS)
                writer.writeheader()
                for record in document['records']:
                    q = record['payload']
                    writer.writerow(dict(subject=q['subject'], topic=q['topic'], question=q['question'], **dict(zip(('option_a', 'option_b', 'option_c', 'option_d'), q['options'])), correct_option='ABCD'[q['answer']], explanation=q['explanation'], source=q['source'], reviewed='false'))
    prompts = defaultdict(list)
    for document in documents:
        for record in document['records']:
            prompts[comparable(record['payload']['question'])].append({'filename': document['filename'], 'number': record['source_number'], 'fingerprint': record['fingerprint']})
    manifest = {
        'archive_sha256': hashlib.sha256(archive_path.read_bytes()).hexdigest(),
        'documents': documents, 'source_question_total': sum(len(doc['records']) for doc in documents),
        'unique_content_records': len({record['fingerprint'] for doc in documents for record in doc['records']}),
        'repeated_prompt_groups': [rows for rows in prompts.values() if len(rows) > 1],
        'note': 'Source keys and rationales are preserved. Questions remain unreviewed; factual accuracy and current-affairs freshness require teacher approval before publication.',
    }
    with (output / 'prepared-bank.json').open('w', encoding='utf-8') as stream:
        json.dump(manifest, stream, ensure_ascii=False, indent=2)
    return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zip', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    manifest = prepare(args.zip, args.output)
    for document in manifest['documents']:
        print(document['test_key'], len(document['records']), 'questions;', document['by_subject'], '; issues:', document['issues'])
    print('Source total:', manifest['source_question_total'], '| Unique content records:', manifest['unique_content_records'], '| Repeated prompt groups:', len(manifest['repeated_prompt_groups']))
    print('Prepared:', args.output / 'prepared-bank.json')

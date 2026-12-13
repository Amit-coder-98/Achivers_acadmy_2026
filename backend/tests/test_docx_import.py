import csv
import copy
import importlib
import io
from pathlib import Path
import sys
from xml.sax.saxutils import escape
import zipfile
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
prepare = importlib.import_module('prepare_docx_bank')
operator = importlib.import_module('import_prepared_bank')


def docx(lines):
    stream = io.BytesIO()
    paragraphs = ''.join('<w:p><w:r><w:t>' + escape(line) + '</w:t></w:r></w:p>' for line in lines)
    with zipfile.ZipFile(stream, 'w') as archive:
        archive.writestr('word/document.xml', '<w:document xmlns:w="' + prepare.W + '"><w:body>' + paragraphs + '</w:body></w:document>')
    return stream.getvalue()


def q_payload(text='A representative original question?'):
    return dict(subject='CA', topic='Source topic', question=text, options=['One', 'Two', 'Three', 'Four'], answer=0,
                explanation='Original explanation with Unicode ₹ and Ω.', source='Source.docx #Q001', reviewed=False)


def test_numbered_statement_and_explanation_paragraphs_remain_in_their_question():
    data = docx(['Q.72. Consider the following statements:', '1. GDP concerns domestic production.', '2. GNP includes NFIA.',
                 'A. Only 1', 'B. Only 2', 'C. Both', 'D. Neither', 'Correct Answer: C', 'Explanation (English):',
                 '1. The first statement is correct.', '2. The second statement is correct.'])
    result = prepare.parse_document('100 INDIAN ECONOMY PRACTICE TEST.docx', data)
    assert len(result['records']) == 1
    payload = result['records'][0]['payload']
    assert '1. GDP concerns domestic production.' in payload['question']
    assert '2. The second statement is correct.' in payload['explanation']
    assert payload['answer'] == 2


def test_mock_subheadings_map_physics_and_biology_to_separate_science_subjects():
    lines = ['4. GENERAL SCIENCE – 15 QUESTIONS', 'Physics – 3 questions', '36. What is a physical quantity?',
             'A. One', 'B. Two', 'C. Three', 'D. Four', 'Correct Answer: A', 'Rationale: Source rationale.',
             'Biology (Botany & Zoology) – 5 questions', '42. What is a biological structure?',
             'A. First', 'B. Second', 'C. Third', 'D. Fourth', 'Correct Answer: B', 'Rationale: Another rationale.']
    result = prepare.parse_document('MOCK TEST -I (1).docx', docx(lines))
    assert [record['payload']['subject'] for record in result['records']] == ['GS1', 'GS2']


def test_duplicate_option_repair_is_tracked_as_unreviewed_draft_and_source_unchanged():
    data = docx(['Q41. Rearrange FATHER by swapping pairs.', 'A) AFHTRE', 'B) AFHTER', 'C) AFHTRE', 'D) FAHTRE',
                 'Correct Answer: A) AFHTRE', 'Rationale: Swap consecutive letter pairs.'])
    before = bytes(data)
    result = prepare.parse_document('100 MATHS AND INTELLIGENCE PRACTICE QUESTIONS.docx', data)
    payload = result['records'][0]['payload']
    assert data == before
    assert payload['answer'] == 0 and payload['options'][0] == 'AFHTRE'
    assert len(set(payload['options'])) == 4 and not payload['reviewed']
    assert result['draft_corrections'][0]['original'] == 'AFHTRE'
    assert 'teacher approval' in result['draft_corrections'][0]['reason']


def test_missing_series_has_explicit_draft_provenance():
    result = prepare.parse_document('100 MATHS AND INTELLIGENCE PRACTICE QUESTIONS.docx', docx([
        'Q9. Find the missing number:', 'A) 14', 'B) 15', 'C) 16', 'D) 18', 'Correct Answer: B) 15', 'Rationale: The series increases by 3 each time.'
    ]))
    assert '3, 6, 9, 12, ?' in result['records'][0]['payload']['question']
    assert result['records'][0]['payload']['answer'] == 1
    assert not result['records'][0]['payload']['reviewed']
    assert 'not claimed as recovered source text' in result['draft_corrections'][0]['reason']


def test_import_plan_reuses_identical_content_but_preserves_changed_option_order():
    first = q_payload()
    same_content = dict(first, source='Other source.docx #Q010')
    variant = dict(first, options=['Two', 'One', 'Three', 'Four'], answer=1, source='Third source.docx #Q020')
    records = [{'payload': q, 'fingerprint': prepare.fingerprint(q)} for q in (first, same_content, variant)]
    manifest = {'documents': [{'records': records}]}
    plan = operator.build_plan(manifest, [])
    assert len(plan['csv_records']) == 1
    assert len(plan['variant_records']) == 1
    again = operator.build_plan(manifest, [dict(first, id='existing-1'), dict(variant, id='existing-2')])
    assert again['csv_records'] == [] and again['variant_records'] == []


def test_csv_roundtrip_preserves_unicode_commas_and_multiline_explanations():
    payload = q_payload('Which symbol is shown, ₹ or Ω?')
    payload['explanation'] = 'First line, with a comma.\nSecond line contains "quotes" and Ω.'
    row = list(csv.DictReader(io.StringIO(operator.as_csv([{'payload': payload}]))))[0]
    assert row['question'] == payload['question']
    assert row['explanation'] == payload['explanation']
    assert row['correct_option'] == 'A' and row['reviewed'] == 'false'


@pytest.mark.parametrize('filename', prepare.FILE_ALIASES)
def test_revised_filenames_preserve_actual_source_provenance(filename):
    result = prepare.parse_document(filename, docx([
        'Q1. Which source question is being imported?',
        'A. First', 'B. Second', 'C. Third', 'D. Fourth',
        'Correct Answer: A', 'Rationale: The first option is the source answer.',
    ]))
    assert result['test_key'] == prepare.FILES[prepare.FILE_ALIASES[filename]][0]
    assert result['records'][0]['payload']['source'].startswith(filename + ' #Q001')


def revision_fixture():
    old = dict(q_payload(), id='old-id', isCurrent=True, archived=False)
    new = dict(q_payload('A corrected source question?'), source='Updated.docx #Q001')
    manifest = {'documents': [{'test_key': 'ca', 'records': [{'source_number': 1, 'payload': new, 'fingerprint': prepare.fingerprint(new)}]}]}
    previous = {'source_documents': [{'filename': '100 CURRENT AFFAIRS PRACTICE TEST.docx',
                                     'records': [{'source_number': 1, 'id': old['id'], 'fingerprint': prepare.fingerprint(old)}]}]}
    return old, new, manifest, previous


def test_revision_plan_uses_versions_preserves_inputs_and_can_be_repeated():
    old, new, manifest, previous = revision_fixture()
    original = copy.deepcopy((old, manifest, previous))
    plan = operator.build_revision_plan(manifest, [old], previous)
    assert plan['csv_records'] == [] and plan['variant_records'] == []
    assert len(plan['version_records']) == 1
    assert plan['version_records'][0]['previous_id'] == 'old-id'
    assert (old, manifest, previous) == original
    stored = [dict(old, isCurrent=False), dict(new, id='new-id', isCurrent=True, archived=False)]
    repeated = operator.build_revision_plan(manifest, stored, previous)
    assert repeated['csv_records'] == repeated['variant_records'] == repeated['version_records'] == []


@pytest.mark.parametrize('changed', [
    {'reviewed': True}, {'isCurrent': False}, {'archived': True}, {'question': 'A teacher edited this question.'},
])
def test_revision_plan_refuses_to_overwrite_teacher_changes(changed):
    old, _, manifest, previous = revision_fixture()
    old.update(changed)
    with pytest.raises(ValueError, match='edited, reviewed or archived'):
        operator.build_revision_plan(manifest, [old], previous)

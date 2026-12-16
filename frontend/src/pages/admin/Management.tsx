import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Archive,
  BookOpen,
  Check,
  Clock3,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileText,
  Plus,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import {
  Badge,
  EmptyState,
  Modal,
  PageTitle,
  Progress,
  Select,
  SubjectIcon,
  useToast,
} from '../../components/ui'
import { MetricCard } from '../../components/visuals'
import { subjects } from '../../data/catalog'
import { SearchBox } from '../../layouts/PortalLayout'
import { useAdminData, type ManagedQuestion } from '../../store/AdminData'
import { api, errorMessage } from '../../services/api'
import { downloadCsv, formatDate, today } from '../../utils/format'
import type { TestInfo } from '../../types'

export function Payments() {
  const { payments, students, refresh } = useAdminData()
  const [search, setSearch] = useState(''),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const operation = useRef(crypto.randomUUID()),
    toast = useToast()
  const filtered = payments.filter((payment) =>
    `${payment.student} ${payment.method} ${payment.reference}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await api.post('/admin/payments', {
        operationId: operation.current,
        studentId: data.get('student'),
        amount: Number(data.get('amount')),
        method: data.get('method'),
        paid: data.get('paid'),
        reference: data.get('reference'),
        verified: data.get('verified') === 'on',
      })
      await refresh()
      setOpen(false)
      operation.current = crypto.randomUUID()
      toast('Verified payment saved. Subscription access is managed separately.')
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="ACADEMY FINANCES"
        title="Payments"
        action={
          <button
            className="button button-primary"
            onClick={() => {
              setError('')
              setOpen(true)
            }}
          >
            <Plus size={17} />
            Record payment
          </button>
        }
      />
      <div className="metric-grid collection-metrics">
        <MetricCard
          icon={CreditCard}
          label="Total collected"
          tone="green"
          value={`₹${payments.reduce((sum, payment) => sum + payment.amount, 0).toLocaleString('en-IN')}`}
        />
        <MetricCard icon={Check} label="Verified payments" value={payments.length} />
        <MetricCard
          icon={CreditCard}
          label="UPI payments"
          tone="purple"
          value={payments.filter((payment) => payment.method === 'UPI').length}
        />
        <MetricCard
          icon={FileText}
          label="Cash payments"
          tone="amber"
          value={payments.filter((payment) => payment.method === 'Cash').length}
        />
      </div>
      <div className="panel">
        <div className="filter-toolbar table-toolbar">
          <SearchBox value={search} onChange={setSearch} placeholder="Search payments…" />
          <button
            className="button button-outline"
            onClick={() =>
              downloadCsv('achivers-academy-payments.csv', [
                ['Student', 'Amount INR', 'Method', 'Date', 'Reference', 'Verified by'],
                ...filtered.map((item) => [
                  item.student,
                  item.amount,
                  item.method,
                  item.paid,
                  item.reference,
                  item.teacher,
                ]),
              ])
            }
          >
            <Download size={16} />
            Export ledger
          </button>
        </div>
        {filtered.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>STUDENT</th>
                  <th>AMOUNT</th>
                  <th>METHOD</th>
                  <th>PAID ON</th>
                  <th>VERIFIED BY</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <strong className="cell-title">{payment.student}</strong>
                      <small className="cell-subtitle">
                        {payment.reference || 'No reference supplied'}
                      </small>
                    </td>
                    <td>₹{payment.amount.toLocaleString('en-IN')}</td>
                    <td>{payment.method}</td>
                    <td>{formatDate(payment.paid)}</td>
                    <td>{payment.teacher}</td>
                    <td>
                      <Badge tone="green">Verified</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No matching payments"
            description="Try a student name, payment method, or reference."
          />
        )}
      </div>
      {open && (
        <Modal
          title="Record payment"
          description="Only record a payment after independently verifying receipt."
          onClose={() => {
            if (!busy) setOpen(false)
          }}
        >
          <form className="form-stack" onSubmit={(event) => void save(event)}>
            <label>
              Student
              <Select name="student" required>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name}
                  </option>
                ))}
              </Select>
            </label>
            <div className="form-row">
              <label>
                Amount received (₹)
                <input name="amount" type="number" min="1" max="100000" step="0.01" required />
              </label>
              <label>
                Payment method
                <Select name="method">
                  <option>UPI</option>
                  <option>Cash</option>
                  <option>Bank transfer</option>
                </Select>
              </label>
            </div>
            <label>
              Date received
              <input name="paid" type="date" defaultValue={today()} max={today()} required />
            </label>
            <label>
              Reference (optional)
              <input
                name="reference"
                maxLength={80}
                placeholder="A receipt or transfer reference"
              />
            </label>
            <label className="agreement">
              <input type="checkbox" name="verified" required />
              <span>I have verified that this payment was received.</span>
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button button-primary" disabled={busy}>
              <ShieldCheck size={17} />
              {busy ? 'Recording…' : 'Record verified payment'}
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}

export function QuestionBank() {
  const { questions, tests, refresh } = useAdminData()
  const publishedTests = tests.filter((test) => test.status === 'PUBLISHED' && !test.superseded)
  const publishedSlots = publishedTests.reduce(
    (total, test) => total + (test.questionIds?.length ?? test.questionCount ?? 0),
    0,
  )
  const uniqueQuestions = questions.filter((question) => !question.archived).length
  const [search, setSearch] = useState(''),
    [subject, setSubject] = useState('all'),
    [page, setPage] = useState(1)
  const [open, setOpen] = useState(false),
    [editor, setEditor] = useState<ManagedQuestion | null>(null),
    [preview, setPreview] = useState<ManagedQuestion | null>(null)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [importOpen, setImportOpen] = useState(false),
    [csv, setCsv] = useState('')
  const [validation, setValidation] = useState<{
    valid: number
    errors: { row: number; message: string }[]
    imported: number
  } | null>(null)
  const toast = useToast()
  const filtered = questions.filter(
    (question) =>
      !question.archived &&
      `${question.question} ${question.topic}`.toLowerCase().includes(search.toLowerCase()) &&
      (subject === 'all' || question.subject === subject),
  )
  useEffect(() => {
    setPage((current) => Math.min(current, Math.max(1, Math.ceil(filtered.length / 7))))
  }, [filtered.length])
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    const payload = {
      subject: data.get('subject'),
      topic: data.get('topic'),
      question: data.get('question'),
      options: ['a', 'b', 'c', 'd'].map((key) => String(data.get(key)).trim()),
      answer: Number(data.get('answer')),
      explanation: data.get('explanation'),
      source: data.get('source'),
      reviewed: data.get('reviewed') === 'on',
    }
    try {
      if (editor) await api.patch(`/admin/questions/${editor.id}`, payload)
      else await api.post('/admin/questions', payload)
      await refresh()
      setOpen(false)
      setPage(1)
      toast(
        editor
          ? 'A new question version has been saved. Old attempts retain their original version.'
          : 'Question saved to the academy bank.',
      )
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  const archive = async (question: ManagedQuestion) => {
    setBusy(true)
    setError('')
    try {
      await api.post(`/admin/questions/${question.id}/archive`)
      await refresh()
      setPreview(null)
      setPage(1)
      toast('Question archived. Existing attempts retain their original question.')
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  const importCsv = async (previewOnly: boolean) => {
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post('/admin/questions/import', { csv, preview: previewOnly })
      setValidation(data)
      if (data.imported) {
        await refresh()
        setImportOpen(false)
        setCsv('')
        setValidation(null)
        toast(`${data.imported} questions imported successfully.`)
      }
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="LEARNING CONTENT"
        title="Question bank"
        action={
          <div className="toolbar-group">
            <button
              className="button button-outline"
              onClick={() => {
                setError('')
                setImportOpen(true)
              }}
            >
              <Upload size={16} />
              Import CSV
            </button>
            <button
              className="button button-primary"
              onClick={() => {
                setEditor(null)
                setError('')
                setOpen(true)
              }}
            >
              <Plus size={17} />
              Add question
            </button>
          </div>
        }
      />
      <div className="metric-grid collection-metrics">
        <MetricCard
          icon={BookOpen}
          label="Unique questions"
          value={uniqueQuestions}
        />
        <MetricCard
          icon={Check}
          label="Reviewed"
          tone="green"
          value={questions.filter((question) => !question.archived && question.reviewed).length}
        />
        <MetricCard
          icon={Clock3}
          label="Awaiting review"
          tone="amber"
          value={questions.filter((question) => !question.archived && !question.reviewed).length}
        />
        <MetricCard
          icon={Archive}
          label="Archived"
          tone="purple"
          value={questions.filter((question) => question.archived).length}
        />
      </div>
      <div className="notice">
        <FileText size={21} />
        <p>
          <strong>{publishedSlots.toLocaleString('en-IN')} published test questions</strong> across{' '}
          {publishedTests.length} {publishedTests.length === 1 ? 'paper' : 'papers'}. Shared questions
          count once in the unique question bank and once for each paper that uses them.
        </p>
      </div>
      <div className="panel">
        <div className="filter-toolbar table-toolbar">
          <SearchBox
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            placeholder="Search questions or topics…"
          />
          <Select
            aria-label="Question subject"
            value={subject}
            onChange={(event) => {
              setSubject(event.target.value)
              setPage(1)
            }}
          >
            <option value="all">All subjects</option>
            {subjects.map((item) => (
              <option key={item.code} value={item.code}>
                {item.shortName}
              </option>
            ))}
          </Select>
        </div>
        {filtered.length ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>QUESTION</th>
                    <th>SUBJECT</th>
                    <th>TOPIC</th>
                    <th>STATE</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice((page - 1) * 7, page * 7).map((question) => (
                    <tr key={question.id}>
                      <td className="question-text-cell">
                        <span className="question-stem-clamp">{question.question}</span>
                        <small className="cell-subtitle">Version {question.version}</small>
                      </td>
                      <td>
                        <Badge tone="blue">{question.subject}</Badge>
                      </td>
                      <td>{question.topic}</td>
                      <td>
                        <Badge tone={question.reviewed ? 'green' : 'amber'}>
                          {question.reviewed ? 'Reviewed' : 'Needs review'}
                        </Badge>
                      </td>
                      <td>
                        <div className="toolbar-group">
                          <button
                            className="icon-button"
                            aria-label={`Preview question ${question.id}`}
                            onClick={() => {
                              setError('')
                              setPreview(question)
                            }}
                          >
                            <Eye size={18} />
                          </button>
                          <button
                            className="icon-button"
                            aria-label={`Edit question ${question.id}`}
                            onClick={() => {
                              setEditor(question)
                              setError('')
                              setOpen(true)
                            }}
                          >
                            <Edit3 size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-pagination">
              <span>{filtered.length} questions</span>
              <div>
                <button
                  className="button button-outline button-small"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                <span>
                  {page} / {Math.ceil(filtered.length / 7)}
                </span>
                <button
                  className="button button-outline button-small"
                  disabled={page * 7 >= filtered.length}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        ) : (
          <EmptyState
            title="No questions match these filters"
            description="Choose another subject or search term."
          />
        )}
      </div>
      {open && (
        <Modal
          title={editor ? 'Edit question' : 'Add question'}
          onClose={() => {
            if (!busy) setOpen(false)
          }}
          wide
        >
          <form className="form-stack" onSubmit={(event) => void save(event)}>
            <div className="form-row">
              <label>
                Subject
                <Select name="subject" defaultValue={editor?.subject || 'CA'}>
                  {subjects.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label>
                Topic
                <input
                  name="topic"
                  required
                  minLength={2}
                  maxLength={100}
                  defaultValue={editor?.topic}
                />
              </label>
            </div>
            <label>
              Question
              <textarea
                name="question"
                required
                minLength={10}
                maxLength={2000}
                rows={3}
                defaultValue={editor?.question}
              />
            </label>
            <div className="form-row">
              {['a', 'b', 'c', 'd'].map((option, index) => (
                <label key={option}>
                  Option {option.toUpperCase()}
                  <input
                    name={option}
                    maxLength={500}
                    required
                    defaultValue={editor?.options[index]}
                  />
                </label>
              ))}
            </div>
            <label>
              Correct answer
              <Select name="answer" defaultValue={editor?.answer ?? 0}>
                {['A', 'B', 'C', 'D'].map((option, index) => (
                  <option key={option} value={index}>
                    Option {option}
                  </option>
                ))}
              </Select>
            </label>
            <label>
              Explanation
              <textarea
                name="explanation"
                rows={3}
                required
                minLength={5}
                maxLength={3000}
                defaultValue={editor?.explanation}
              />
            </label>
            <label>
              Source
              <input
                name="source"
                maxLength={300}
                defaultValue={editor?.source || 'Teacher authored'}
                required
              />
            </label>
            <label className="agreement">
              <input type="checkbox" name="reviewed" defaultChecked={editor?.reviewed} />
              <span>I have verified the question, correct answer and explanation.</span>
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button button-primary" disabled={busy}>
              <Check size={16} />
              {busy ? 'Saving…' : editor ? 'Save new version' : 'Save question'}
            </button>
          </form>
        </Modal>
      )}
      {preview && (
        <Modal
          title="Question preview"
          description={`${preview.subject} · ${preview.topic} · Version ${preview.version}`}
          onClose={() => setPreview(null)}
        >
          <h3 className="question-preview-stem">{preview.question}</h3>
          <div className="preview-answer-options">
            {preview.options.map((option, index) => (
              <div key={option}>
                <span>{String.fromCharCode(65 + index)}</span>
                {option}
                {preview.answer === index && <Badge tone="green">Correct</Badge>}
              </div>
            ))}
          </div>
          <div className="explanation">
            <strong>Explanation</strong>
            <p>{preview.explanation}</p>
            <small>{preview.source}</small>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="button button-outline"
            disabled={busy}
            onClick={() => void archive(preview)}
          >
            <Archive size={16} />
            Archive question
          </button>
        </Modal>
      )}
      {importOpen && (
        <Modal
          title="Import questions"
          description="Upload a CSV with up to 200 questions. Validate the entire batch before importing."
          onClose={() => {
            if (!busy) setImportOpen(false)
          }}
          wide
        >
          <div className="form-stack">
            <button
              className="button button-outline"
              onClick={() =>
                downloadCsv('achivers-question-template.csv', [
                  [
                    'subject',
                    'topic',
                    'question',
                    'option_a',
                    'option_b',
                    'option_c',
                    'option_d',
                    'correct_option',
                    'explanation',
                    'source',
                    'reviewed',
                  ],
                ])
              }
            >
              <Download size={16} />
              Download CSV template
            </button>
            <p className="muted">
              Use subject codes CA, POL, HIS, GEO, ECO, GS1, GS2, MAT. correct_option uses 0 for A
              through 3 for D. Set reviewed to true only after verification.
            </p>
            <label>
              Question CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  setValidation(null)
                  setError('')
                  if (file) {
                    if (file.size > 900000) {
                      setError('Choose a CSV smaller than 900 KB.')
                      return
                    }
                    void file.text().then(setCsv)
                  }
                }}
              />
            </label>
            {validation && (
              <div className={`notice ${validation.errors.length ? 'notice-amber' : ''}`}>
                <div>
                  <strong>
                    {validation.valid} valid rows · {validation.errors.length} issues
                  </strong>
                  {validation.errors.map((item, index) => (
                    <p key={index}>
                      Row {item.row}: {item.message}
                    </p>
                  ))}
                </div>
              </div>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button
                className="button button-outline"
                disabled={!csv || busy}
                onClick={() => void importCsv(true)}
              >
                Validate CSV
              </button>
              <button
                className="button button-primary"
                disabled={
                  busy || !validation || validation.errors.length > 0 || validation.valid === 0
                }
                onClick={() => void importCsv(false)}
              >
                {busy ? 'Processing…' : 'Import validated questions'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

export function TestManagement() {
  const { tests, questions, refresh } = useAdminData(),
    toast = useToast()
  const [selected, setSelected] = useState<TestInfo | null>(null),
    [chosen, setChosen] = useState<string[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [publishedQuestions, setPublishedQuestions] = useState<ManagedQuestion[]>([])
  const available = (selected?.status === 'PUBLISHED' ? publishedQuestions : questions).filter(
    (question) =>
      !question.archived && (!selected?.subject || question.subject === selected.subject),
  )
  const save = async () => {
    if (!selected) return
    setBusy(true)
    setError('')
    try {
      await api.patch(`/admin/tests/${selected.id}`, { questionIds: chosen, durationSeconds: 3600 })
      await refresh()
      setSelected(null)
      toast('Test draft saved. Existing attempts retain their original questions.')
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  const publish = async (test: TestInfo) => {
    setBusy(true)
    try {
      await api.post(`/admin/tests/${test.id}/publish`)
      await refresh()
      toast('Test published and available to active students.')
    } catch (failure) {
      toast(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  const createVersion = async (test: TestInfo) => {
    setBusy(true)
    try {
      const { data } = await api.post(`/admin/tests/${test.id}/new-version`)
      await refresh()
      setSelected(data)
      setChosen(data.questionIds)
      setError('')
      toast(
        'New draft version created. The published version remains available until this draft is published.',
      )
    } catch (failure) {
      toast(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <PageTitle eyebrow="LEARNING CONTENT" title="Test management" />
      <div className="notice notice-amber">
        <ShieldCheck size={21} />
        <p>
          Published papers are available to active students. Each full paper needs{' '}
          <strong>100 distinct, reviewed questions.</strong>
        </p>
      </div>
      <div className="panel table-scroll">
        <table>
          <thead>
            <tr>
              <th>TEST</th>
              <th>TYPE</th>
              <th>QUESTIONS</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {tests.map((test) => (
              <tr key={test.id}>
                <td>
                  <span className="test-management-title">
                    <SubjectIcon
                      name={test.type === 'mock' ? 'trophy' : 'book'}
                      color={test.type === 'mock' ? 'amber' : 'blue'}
                      size={20}
                    />
                    <span>
                      <strong className="cell-title">{test.title}</strong>
                      <small className="cell-subtitle">
                        {Math.round((test.durationSeconds || 3600) / 60)} min · +1 / −0.25
                      </small>
                    </span>
                  </span>
                </td>
                <td>{test.type === 'mock' ? 'Mixed mock' : 'Subject practice'}</td>
                <td>
                  <span className="test-count-visual">
                    <span>{test.questionCount} / 100</span>
                    <Progress value={test.questionCount || 0} />
                  </span>
                </td>
                <td>
                  <Badge tone={test.superseded ? 'blue' : test.status === 'PUBLISHED' ? 'green' : 'amber'}>
                    {test.superseded
                      ? 'Previous version'
                      : test.status === 'DEMO'
                      ? 'Sample'
                      : test.status === 'PUBLISHED'
                        ? 'Published'
                        : 'Draft'}
                  </Badge>
                </td>
                <td>
                  <div className="toolbar-group">
                    <button
                      className="text-link"
                      onClick={() => {
                        setSelected(test)
                        setChosen(test.questionIds || [])
                        setError('')
                        setPublishedQuestions([])
                        if (test.status === 'PUBLISHED')
                          void api
                            .get(`/admin/tests/${test.id}/questions`)
                            .then((response) => setPublishedQuestions(response.data))
                            .catch((failure) => setError(errorMessage(failure)))
                      }}
                    >
                      {test.status === 'PUBLISHED' ? 'View' : 'Configure'}
                    </button>
                    {test.status === 'PUBLISHED' && (
                      <button
                        className="button button-outline button-small"
                        disabled={busy}
                        onClick={() => void createVersion(test)}
                      >
                        New version
                      </button>
                    )}
                    <button
                      className="button button-outline button-small"
                      disabled={busy || test.status === 'PUBLISHED'}
                      onClick={() => void publish(test)}
                    >
                      Publish
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected && (
        <Modal
          title={selected.title}
          description={`${chosen.length} / 100 questions selected. Review and save the draft before publishing.`}
          onClose={() => {
            if (!busy) setSelected(null)
          }}
          wide
        >
          <div className="test-picker">
            <div className="toolbar-group">
              <button
                className="button button-outline button-small"
                disabled={selected.status === 'PUBLISHED'}
                onClick={() => setChosen(available.slice(0, 100).map((question) => question.id))}
              >
                Select available
              </button>
              <button
                className="button button-ghost"
                disabled={selected.status === 'PUBLISHED'}
                onClick={() => setChosen([])}
              >
                Clear selection
              </button>
            </div>
            {available.map((question) => (
              <label className="test-picker-row" key={question.id}>
                <input
                  type="checkbox"
                  disabled={
                    selected.status === 'PUBLISHED' ||
                    (chosen.length >= 100 && !chosen.includes(question.id))
                  }
                  checked={chosen.includes(question.id)}
                  onChange={(event) =>
                    setChosen((previous) =>
                      event.target.checked
                        ? [...previous, question.id]
                        : previous.filter((id) => id !== question.id),
                    )
                  }
                />
                <span>
                  <Badge tone="blue">{question.subject}</Badge>
                  <strong>{question.question}</strong>
                  <small>
                    {question.reviewed ? 'Teacher reviewed' : 'Review required'} · {question.topic}
                  </small>
                </span>
              </label>
            ))}
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {selected.status !== 'PUBLISHED' && (
            <button
              className="button button-primary"
              disabled={busy || !chosen.length}
              onClick={() => void save()}
            >
              {busy ? 'Saving…' : 'Save test draft'}
            </button>
          )}
        </Modal>
      )}
    </>
  )
}

export function Reports({ audit = false }: { audit?: boolean }) {
  const { students, audit: events } = useAdminData()
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState('all')
  const filtered = students.filter(
    (student) =>
      student.name.toLowerCase().includes(search.toLowerCase()) &&
      (status === 'all' || student.status === status),
  )
  const filteredEvents = events.filter((event) =>
    `${event.action} ${event.actor} ${event.detail}`.toLowerCase().includes(search.toLowerCase()),
  )
  return (
    <>
      <PageTitle
        eyebrow="ACADEMY INSIGHTS"
        title={audit ? 'Activity log' : 'Reports & analytics'}
        action={
          !audit && (
            <button
              className="button button-outline"
              onClick={() =>
                downloadCsv('achivers-academy-student-report.csv', [
                  ['Student', 'Status', 'Attempts', 'Average score %', 'Valid until'],
                  ...filtered.map((student) => [
                    student.name,
                    student.status,
                    student.attempts,
                    student.average,
                    student.expires,
                  ]),
                ])
              }
            >
              <Download size={16} />
              Export report
            </button>
          )
        }
      />
      <div className="panel">
        <div className="filter-toolbar table-toolbar">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder={audit ? 'Search activity…' : 'Find a student…'}
          />
          {!audit && (
            <Select
              aria-label="Report student status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option>Active</option>
              <option>Expired</option>
              <option>Suspended</option>
            </Select>
          )}
        </div>
        {audit ? (
          filteredEvents.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>ACTION</th>
                    <th>DETAILS</th>
                    <th>TEACHER</th>
                    <th>DATE</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEvents.map((event) => (
                    <tr key={event.id}>
                      <td>
                        <Badge tone="blue">{event.action}</Badge>
                      </td>
                      <td>{event.detail}</td>
                      <td>{event.actor}</td>
                      <td>{formatDate(event.time)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No activity found"
              description="Try a different action or teacher name."
            />
          )
        ) : filtered.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>STUDENT</th>
                  <th>STATUS</th>
                  <th>ATTEMPTS</th>
                  <th>AVG. SCORE</th>
                  <th>VALID UNTIL</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <Link
                        className="student-cell"
                        to={`/admin/students?student=${encodeURIComponent(student.id)}`}
                      >
                        <span className={`avatar tone-${student.color}`}>{student.initials}</span>
                        <span>
                          <strong>{student.name}</strong>
                          <small>{student.username}</small>
                        </span>
                      </Link>
                    </td>
                    <td>
                      <Badge tone={student.status === 'Active' ? 'green' : 'amber'}>
                        {student.status}
                      </Badge>
                    </td>
                    <td>{student.attempts}</td>
                    <td>
                      <strong>{student.average}%</strong>
                    </td>
                    <td>{student.expires ? formatDate(student.expires) : 'Not assigned'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No matching students"
            description="Change the search or access filter."
          />
        )}
      </div>
    </>
  )
}

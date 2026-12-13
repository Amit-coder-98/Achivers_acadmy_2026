import { Link } from 'react-router-dom'
import { BookOpen, Check, GraduationCap, ShieldCheck } from 'lucide-react'
import { Badge, Brand, SubjectIcon } from '../../components/ui'
import { StudyIllustration } from '../../components/visuals'
import { subjects } from '../../data/catalog'

export default function Welcome() {
  return (
    <div className="landing-page">
      <header className="landing-nav">
        <Link to="/welcome">
          <Brand />
        </Link>
        <nav>
          <a href="#syllabus">The syllabus</a>
          <a href="#approach">Our approach</a>
          <Link className="button button-primary" to="/login">
            Student sign in
          </Link>
        </nav>
      </header>
      <main>
        <section className="landing-hero">
          <div>
            <Badge tone="blue">MPSC STAFF NURSE · PRELIMINARY EXAMINATION</Badge>
            <h1>
              Prepare with purpose.
              <br />
              <em>Practice with confidence.</em>
            </h1>
            <p>
              Subject practice, mock tests, and progress insights for your MPSC Staff Nurse prelims.
            </p>
            <div className="landing-hero-actions">
              <Link className="button button-primary button-large" to="/">
                Start learning
              </Link>
              <Link className="button button-outline button-large" to="/login">
                Sign in
              </Link>
            </div>
            <span className="landing-trust">
              <ShieldCheck size={17} />
              Guided by your teachers. At your pace.
            </span>
          </div>
          <div className="landing-art">
            <StudyIllustration />
            <div className="landing-art-badge">
              <GraduationCap size={22} />
              <span>
                YOUR LEARNING SPACE<strong>MPSC Staff Nurse</strong>
              </span>
            </div>
          </div>
        </section>
        <section className="landing-section" id="approach">
          <span className="eyebrow">A FOCUSED LEARNING EXPERIENCE</span>
          <h2>Everything in one place.</h2>
          <div className="landing-feature-grid">
            {[
              ['Subject practice', 'Choose a subject and build your knowledge.'],
              ['Mock tests', 'Practice your timing across all eight subjects.'],
              ['Progress insights', 'Review scores, answers, and explanations.'],
            ].map(([title, description], index) => (
              <article key={title}>
                <span className="subject-icon tone-blue">
                  {index === 0 ? <BookOpen /> : index === 1 ? <GraduationCap /> : <Check />}
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="landing-section landing-syllabus" id="syllabus">
          <span className="eyebrow">YOUR PRELIMS SYLLABUS</span>
          <h2>Eight subjects. One clear path.</h2>
          <div className="landing-subject-tiles">
            {subjects.map((subject) => (
              <Link key={subject.code} to="/practice">
                <SubjectIcon name={subject.icon} color={subject.color} size={21} />
                <span>{subject.shortName}</span>
              </Link>
            ))}
          </div>
          <Link className="button button-primary" to="/practice">
            Explore the subjects
          </Link>
        </section>
      </main>
      <footer className="landing-footer">
        <Brand />
        <span>© 2026 Achivers Academy · Learn at your pace.</span>
        <Link to="/admin">Teacher workspace</Link>
      </footer>
    </div>
  )
}

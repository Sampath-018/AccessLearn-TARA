import { Accessibility, Atom, BookOpen, Layers, PenTool } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Progress, percentage, Arrow } from './Common'
import { courseLanguage, courseStudioPath } from '../../shared/course-studio.mjs'
import { programLanguages } from '../../shared/studio.mjs'

export function CourseCard({ course, student = false }) {
  const language = courseLanguage(course.id)
  const subject = language || (/react/i.test(course.title)
    ? 'react'
    : /design/i.test(course.title)
      ? 'design'
      : /accessib/i.test(course.title)
        ? 'access'
        : 'general')
  const Illustration = { react: Atom, design: PenTool, access: Accessibility, general: Layers }[subject]
  const path = (student ? '/student/courses/' : '/courses/') + course.id
  const next = student && course.lessons?.find((item) => !item.completed)
  const count = course.lessons_count
  const action = student
    ? next
      ? course.completed_count
        ? 'Resume lesson'
        : 'Start lesson'
      : 'Review course'
    : 'View course'
  return (
    <article className="course-card">
      <div className={'course-cover cover-' + subject} aria-hidden="true">
        <svg className="ribbons" viewBox="0 0 380 105" fill="none" preserveAspectRatio="none">
          {Array.from({ length: 10 }, (_, i) => (
            <path
              key={i}
              d={
                'M-5 ' +
                (85 + i * 5) +
                ' C 85 ' +
                (140 - i * 6) +
                ' 155 ' +
                (160 - i * 14) +
                ' 233 ' +
                (60 - i * 7) +
                ' S 359 ' +
                (2 + i * 11) +
                ' 393 ' +
                (50 + i * 9)
              }
              stroke="currentColor"
              strokeWidth="1.4"
            />
          ))}
        </svg>
        <span>
          {language ? <strong className="course-language-mark">{programLanguages[language].label}</strong> : <Illustration size={36} strokeWidth={1.8} />}
        </span>
      </div>
      <div className="course-card-top">
        <span className="pill">{course.level}</span>
        <span className="lesson-count">
          <BookOpen size={15} /> {count} {count === 1 ? 'lesson' : 'lessons'}
        </span>
      </div>
      <h2>
        <Link to={path}>{course.title}</Link>
      </h2>
      <p>{course.description}</p>
      {student && (
        <>
          <Progress
            value={percentage(course)}
            label={course.completed_count + ' of ' + count + ' lessons'}
          />
          {next && <p className="next-label">Up next · {next.title}</p>}
        </>
      )}
      <Link
        className={'button ' + (next ? '' : 'secondary')}
        to={next ? '/student/lessons/' + next.id : path}
      >
        {action}
        <span className="sr-only"> {next ? next.title : course.title}</span>
        <Arrow />
      </Link>
      {language && <Link className="button secondary course-studio-link" to={courseStudioPath(course.id)} reloadDocument>Open {programLanguages[language].label} Code Studio <Arrow/></Link>}
    </article>
  )
}

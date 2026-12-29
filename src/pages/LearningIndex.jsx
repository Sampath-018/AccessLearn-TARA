import { Link } from 'react-router-dom'
import { PageHeading, State } from '../components/Common'
import { useLearning } from '../hooks/useLearning'

export default function LearningIndex({ quizzes = false }) {
  const data = useLearning()
  const label = quizzes ? 'Quizzes' : 'Lessons'
  return (
    <>
      <PageHeading
        eyebrow="My learning"
        title={label}
        action={<Link to="/courses">Browse courses</Link>}
      >
        {quizzes
          ? 'Take a module quiz or review your latest result. Each attempt is saved separately.'
          : 'Choose a lesson from any course you’re enrolled in.'}
      </PageHeading>
      <State {...data} retry={data.reload} />
      {data.status === 'ready' && !data.courses.length && (
        <div className="panel empty">
          <h2>Choose a course first</h2>
          <p>Enroll to see your {label.toLowerCase()} here.</p>
          <Link className="button" to="/courses">
            Choose a course
          </Link>
        </div>
      )}
      {data.status === 'ready' &&
        data.courses.map((course) => {
          const items = quizzes ? course.quizzes : course.lessons
          return (
            <section className="panel" key={course.id}>
              <h2>
                <Link to={'/student/courses/' + course.id}>{course.title}</Link>
              </h2>
              {!items.length && <p>No {label.toLowerCase()} in this course yet.</p>}
              <ol className="resource-list">
                {items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <span className="muted">{item.module_title}</span>
                      <Link to={'/student/' + (quizzes ? 'quizzes' : 'lessons') + '/' + item.id}>
                        {item.title}
                      </Link>
                    </div>
                    {quizzes ? (
                      item.last_attempt_id ? (
                        <Link to={'/student/results/' + item.last_attempt_id}>
                          {item.passed ? 'Passed' : 'Try again'} · {Number(item.percentage)}% · Last
                          result<span className="sr-only"> for {item.title}</span>
                        </Link>
                      ) : (
                        <span className="pill">Pass mark {item.pass_percent}%</span>
                      )
                    ) : (
                      <span className={'pill ' + (item.completed ? 'done' : '')}>
                        {item.completed ? 'Completed' : 'To do'}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )
        })}
    </>
  )
}

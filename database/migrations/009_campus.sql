ALTER TABLE courses ADD COLUMN assigned_only boolean NOT NULL DEFAULT false;
ALTER TABLE quiz_attempts ADD COLUMN course_ref uuid;
UPDATE quiz_attempts a SET course_ref=m.course_id FROM quizzes q JOIN modules m ON m.id=q.module_id WHERE q.id=a.quiz_id;
CREATE INDEX attempts_course_ref ON quiz_attempts(course_ref,created_at DESC);
CREATE INDEX enrollments_course ON enrollments(course_id,user_id);

CREATE TABLE class_sessions(
 id uuid PRIMARY KEY,
 course_id uuid REFERENCES courses(id) ON DELETE SET NULL,
 course_title varchar(160) NOT NULL,
 held_on date NOT NULL,
 title varchar(100) NOT NULL,
 revision integer NOT NULL DEFAULT 1,
 recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 voided boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX class_name_per_day ON class_sessions(course_id,held_on,lower(title)) WHERE NOT voided;

CREATE TABLE attendance_entries(
 class_id uuid NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 status varchar(15) NOT NULL DEFAULT 'unmarked' CHECK(status IN ('present','late','absent','excused','unmarked')),
 note varchar(240) NOT NULL DEFAULT '',
 PRIMARY KEY(class_id,student_id)
);
CREATE INDEX attendance_student ON attendance_entries(student_id,class_id);

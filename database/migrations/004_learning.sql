CREATE TABLE courses(
 id uuid PRIMARY KEY,
 title varchar(160) NOT NULL,
 description text NOT NULL,
 level varchar(20) NOT NULL DEFAULT 'Beginner',
 published boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE modules(id uuid PRIMARY KEY,course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,title varchar(160) NOT NULL,position integer NOT NULL CHECK(position>0));
CREATE TABLE lessons(id uuid PRIMARY KEY,module_id uuid NOT NULL REFERENCES modules(id) ON DELETE CASCADE,title varchar(160) NOT NULL,content text NOT NULL,transcript text NOT NULL DEFAULT '',video_url text NOT NULL DEFAULT '',captions_url text NOT NULL DEFAULT '',position integer NOT NULL CHECK(position>0));
CREATE TABLE quizzes(id uuid PRIMARY KEY,module_id uuid UNIQUE NOT NULL REFERENCES modules(id) ON DELETE CASCADE,title varchar(160) NOT NULL,pass_percent integer NOT NULL CHECK(pass_percent BETWEEN 0 AND 100));
CREATE TABLE quiz_questions(id uuid PRIMARY KEY,quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,prompt text NOT NULL,position integer NOT NULL);
CREATE TABLE quiz_options(id uuid PRIMARY KEY,question_id uuid NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,text text NOT NULL,is_correct boolean NOT NULL DEFAULT false,position integer NOT NULL);
CREATE TABLE enrollments(user_id uuid REFERENCES users(id) ON DELETE CASCADE,course_id uuid REFERENCES courses(id) ON DELETE CASCADE,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,course_id));
CREATE TABLE lesson_progress(user_id uuid REFERENCES users(id) ON DELETE CASCADE,lesson_id uuid REFERENCES lessons(id) ON DELETE CASCADE,completed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,lesson_id));
CREATE TABLE quiz_attempts(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,quiz_id uuid REFERENCES quizzes(id) ON DELETE SET NULL,quiz_title text NOT NULL,score integer NOT NULL,total integer NOT NULL CHECK(total>0),percentage numeric NOT NULL,passed boolean NOT NULL,answers jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX modules_course ON modules(course_id);
CREATE INDEX lessons_module ON lessons(module_id);
CREATE INDEX quiz_questions_quiz ON quiz_questions(quiz_id);
CREATE INDEX quiz_options_question ON quiz_options(question_id);
CREATE INDEX quiz_attempts_user ON quiz_attempts(user_id,created_at DESC);


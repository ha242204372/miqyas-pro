-- Idempotent question-bank fixes for existing local databases.
-- Rewrites one copy of each duplicated stem and fills missing Urdu MCQ text.
-- Question ids stay the same, so saved papers and mock exams keep their links.

UPDATE questions q
SET stem_en = v.new_stem, stem_ur = v.stem_ur
FROM chapters ch
JOIN subjects s ON s.id = ch.subject_id
JOIN grades g ON g.id = s.grade_id
JOIN (
  VALUES
    ('9', 'mathematics', 'algebraic-expressions', 'Factorize $x^2 + 5x + 6$.', 'Factorise the quadratic $x^2 + 5x + 6$.', 'دو درجی $x^2 + 5x + 6$ کے اجزائے ضربی بنائیں۔'),
    ('10', 'chemistry', 'organic', 'Differentiate between saturated and unsaturated hydrocarbons.', 'Compare saturated hydrocarbons with unsaturated hydrocarbons.', 'سیر شدہ ہائیڈرو کاربن کا غیر سیر شدہ ہائیڈرو کاربن سے موازنہ کریں۔'),
    ('11', 'physics', 'measurements', 'The SI unit of electric current is:', 'Which SI unit is used to measure electric current?', 'برقی رو ناپنے کے لیے کون سی ایس آئی اکائی استعمال ہوتی ہے؟'),
    ('11', 'physics', 'force-and-motion', 'The SI unit of momentum is:', 'Which SI unit is used to measure momentum?', 'معیار حرکت ناپنے کے لیے کون سی ایس آئی اکائی استعمال ہوتی ہے؟'),
    ('12', 'physics', 'electrostatics', 'State Coulomb''s law.', 'State Coulomb''s law of electrostatic force.', 'برقی سکونی قوت کا کولمب قانون بیان کریں۔'),
    ('12', 'physics', 'thermal-physics', 'What is an ideal gas?', 'Define an ideal gas.', 'مثالی گیس کی تعریف کریں۔'),
    ('12', 'physics', 'space-and-environment', 'What is the greenhouse effect?', 'Define the greenhouse effect.', 'گرین ہاؤس اثر کی تعریف کریں۔'),
    ('12', 'biology', 'ecology', 'What is biodiversity?', 'Define biodiversity.', 'حیاتیاتی تنوع کی تعریف کریں۔'),
    ('12', 'mathematics', 'analytical-geometry', 'Write the distance formula between two points.', 'State the distance formula for two points in a plane.', 'مستوی میں دو نقاط کے فاصلے کا کلیہ بیان کریں۔'),
    ('12', 'chemistry', 'carbonyl-compounds-and-carboxylic-acids', 'Write the formula of ethanoic acid.', 'Write the molecular formula of ethanoic acid.', 'ایتھانوئک ایسڈ کا سالمی کلیہ لکھیں۔')
) AS v(grade, subject, chapter, old_stem, new_stem, stem_ur)
  ON g.slug = v.grade AND s.slug = v.subject AND ch.slug = v.chapter
WHERE q.chapter_id = ch.id
  AND q.stem_en = v.old_stem
  AND NOT EXISTS (
    SELECT 1 FROM questions other
    WHERE other.chapter_id = q.chapter_id AND other.stem_en = v.new_stem AND other.id <> q.id
  );

UPDATE questions
SET stem_ur = 'سیر شدہ ہائیڈرو کاربن کا غیر سیر شدہ ہائیڈرو کاربن سے موازنہ کریں۔',
    answer_key_ur = 'سیر شدہ میں صرف اکہرے بند ہوتے ہیں؛ غیر سیر شدہ میں دوہرے یا تہرے بند ہوتے ہیں۔'
WHERE stem_en = 'Compare saturated hydrocarbons with unsaturated hydrocarbons.';

UPDATE question_answers qa
SET answer_key_ur = q.answer_key_ur, updated_at = now()
FROM questions q
WHERE qa.question_id = q.id
  AND q.stem_en = 'Compare saturated hydrocarbons with unsaturated hydrocarbons.';

UPDATE questions SET stem_ur = 'اگر کسی عدد کا $20\%$، $16$ ہو تو وہ عدد ہے:', options_ur = '["$32$","$64$","$80$","$96$"]'::jsonb, answer_key_ur = '$80$' WHERE stem_en = 'If $20\%$ of a number is $16$, the number is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$80$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'If $20\%$ of a number is $16$, the number is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = '$12$، $18$ اور $30$ کا اوسط ہے:', options_ur = '["$18$","$20$","$22$","$24$"]'::jsonb, answer_key_ur = '$20$' WHERE stem_en = 'The average of $12$, $18$ and $30$ is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$20$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'The average of $12$, $18$ and $30$ is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'اگر $3x + 5 = 20$ ہو تو $x$ برابر ہے:', options_ur = '["$3$","$5$","$7$","$15$"]'::jsonb, answer_key_ur = '$5$' WHERE stem_en = 'If $3x + 5 = 20$, then $x$ equals:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$5$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'If $3x + 5 = 20$, then $x$ equals:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'اگر $a=12$ اور $b=3$ ہو تو $\frac{a}{b}$ کی قیمت ہے:', options_ur = '["$3$","$4$","$9$","$36$"]'::jsonb, answer_key_ur = '$4$' WHERE stem_en = 'The value of $\frac{a}{b}$ if $a=12$ and $b=3$ is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$4$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'The value of $\frac{a}{b}$ if $a=12$ and $b=3$ is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'لمبائی $8\,\mathrm{cm}$ اور چوڑائی $5\,\mathrm{cm}$ والے مستطیل کا رقبہ ہے:', options_ur = '["$13\\,\\mathrm{cm^2}$","$26\\,\\mathrm{cm^2}$","$40\\,\\mathrm{cm^2}$","$80\\,\\mathrm{cm^2}$"]'::jsonb, answer_key_ur = '$40\,\mathrm{cm^2}$' WHERE stem_en = 'The area of a rectangle of length $8\,\mathrm{cm}$ and width $5\,\mathrm{cm}$ is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$40\,\mathrm{cm^2}$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'The area of a rectangle of length $8\,\mathrm{cm}$ and width $5\,\mathrm{cm}$ is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'طبیب کا ہسپتال سے جو تعلق ہے، استاد کا اس سے ہے:', options_ur = '["کتاب","اسکول","طالب علم","چاک"]'::jsonb, answer_key_ur = 'اسکول' WHERE stem_en = 'Physician is to hospital as teacher is to:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = 'اسکول', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'Physician is to hospital as teacher is to:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'قلم کا لکھائی سے جو تعلق ہے، چاقو کا اس سے ہے:', options_ur = '["تیز","کاٹنا","باورچی خانہ","دھات"]'::jsonb, answer_key_ur = 'کاٹنا' WHERE stem_en = 'Pen is to writing as knife is to:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = 'کاٹنا', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'Pen is to writing as knife is to:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'بہترین تکمیل منتخب کریں: باقاعدہ نظرثانی امتحان کی گھبراہٹ ______۔', options_ur = '["بڑھاتی ہے","کم کرتی ہے","نظرانداز کرتی ہے","مؤخر کرتی ہے"]'::jsonb, answer_key_ur = 'کم کرتی ہے' WHERE stem_en = 'Choose the best completion: Regular revision ______ exam anxiety.' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = 'کم کرتی ہے', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'Choose the best completion: Regular revision ______ exam anxiety.' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = '''scarce'' کا متضاد ہے:', options_ur = '["نایاب","وافر","تھوڑا","کم"]'::jsonb, answer_key_ur = 'وافر' WHERE stem_en = 'The opposite of ''scarce'' is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = 'وافر', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'The opposite of ''scarce'' is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'زمین کی سطح کے قریب کشش ثقل کی اسراع تقریباً ہے:', options_ur = '["$9.8\\,\\mathrm{m/s^2}$","$8.9\\,\\mathrm{m/s^2}$","$10.8\\,\\mathrm{m/s^2}$","$1.6\\,\\mathrm{m/s^2}$"]'::jsonb, answer_key_ur = '$9.8\,\mathrm{m/s^2}$' WHERE stem_en = 'The acceleration due to gravity near Earth''s surface is approximately:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$9.8\,\mathrm{m/s^2}$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'The acceleration due to gravity near Earth''s surface is approximately:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'کمیت $m$ کی حرکی توانائی جو رفتار $v$ سے حرکت کر رہی ہو:', options_ur = '["$mv$","$\\frac{1}{2}mv^2$","$mgh$","$\\frac{1}{2}mv$"]'::jsonb, answer_key_ur = '$\frac{1}{2}mv^2$' WHERE stem_en = 'Kinetic energy of a mass $m$ moving with speed $v$ is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$\frac{1}{2}mv^2$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'Kinetic energy of a mass $m$ moving with speed $v$ is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'اوہم کا قانون یوں لکھا جاتا ہے:', options_ur = '["$V = IR$","$V = I/R$","$P = IV$","$Q = It$"]'::jsonb, answer_key_ur = '$V = IR$' WHERE stem_en = 'Ohm''s law is expressed as:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$V = IR$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'Ohm''s law is expressed as:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = '$4\,\Omega$ کی مزاحمت میں $3\,\mathrm{A}$ رو گزر رہی ہے۔ برقی دباؤ کا فرق ہے:', options_ur = '["$7\\,\\mathrm{V}$","$12\\,\\mathrm{V}$","$1.3\\,\\mathrm{V}$","$0.75\\,\\mathrm{V}$"]'::jsonb, answer_key_ur = '$12\,\mathrm{V}$' WHERE stem_en = 'A resistor of $4\,\Omega$ carries a current of $3\,\mathrm{A}$. The potential difference is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$12\,\mathrm{V}$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'A resistor of $4\,\Omega$ carries a current of $3\,\mathrm{A}$. The potential difference is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = '$x^2 - 5x + 6 = 0$ کے جذر ہیں:', options_ur = '["$1$ اور $6$","$2$ اور $3$","$-2$ اور $-3$","$0$ اور $5$"]'::jsonb, answer_key_ur = '$2$ اور $3$' WHERE stem_en = 'The roots of $x^2 - 5x + 6 = 0$ are:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$2$ اور $3$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'The roots of $x^2 - 5x + 6 = 0$ are:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'خط $y = 2x + 1$ کا میلان ہے:', options_ur = '["$1$","$2$","$-2$","$0$"]'::jsonb, answer_key_ur = '$2$' WHERE stem_en = 'The slope of the line $y = 2x + 1$ is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$2$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'The slope of the line $y = 2x + 1$ is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = '$\sin 30^\circ$ برابر ہے:', options_ur = '["$0$","$\\frac{1}{2}$","$\\frac{\\sqrt{3}}{2}$","$1$"]'::jsonb, answer_key_ur = '$\frac{1}{2}$' WHERE stem_en = '$\sin 30^\circ$ equals:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$\frac{1}{2}$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = '$\sin 30^\circ$ equals:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = '$\sin^2\theta + \cos^2\theta$ برابر ہے:', options_ur = '["$0$","$1$","$2$","$\\tan\\theta$"]'::jsonb, answer_key_ur = '$1$' WHERE stem_en = '$\sin^2\theta + \cos^2\theta$ equals:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$1$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = '$\sin^2\theta + \cos^2\theta$ equals:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = '$2x - 7 = 9$ حل کریں۔', options_ur = '["$x = 1$","$x = 8$","$x = 16$","$x = 2$"]'::jsonb, answer_key_ur = '$x = 8$' WHERE stem_en = 'Solve $2x - 7 = 9$.' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$x = 8$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'Solve $2x - 7 = 9$.' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = '$(x+3)(x-3)$ کو پھیلائیں۔', options_ur = '["$x^2 - 9$","$x^2 + 9$","$x^2 - 6x - 9$","$x^2 + 6x - 9$"]'::jsonb, answer_key_ur = '$x^2 - 9$' WHERE stem_en = 'Expand $(x+3)(x-3)$.' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$x^2 - 9$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'Expand $(x+3)(x-3)$.' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'مثلث کے اندرونی زاویوں کا مجموعہ ہے:', options_ur = '["$90^\\circ$","$180^\\circ$","$270^\\circ$","$360^\\circ$"]'::jsonb, answer_key_ur = '$180^\circ$' WHERE stem_en = 'The interior angle sum of a triangle is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$180^\circ$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'The interior angle sum of a triangle is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'رفتار کی تعریف ہے:', options_ur = '["فاصلہ $\\times$ وقت","فاصلہ / وقت","وقت / فاصلہ","اسراع $\\times$ وقت"]'::jsonb, answer_key_ur = 'فاصلہ / وقت' WHERE stem_en = 'Speed is defined as:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = 'فاصلہ / وقت', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'Speed is defined as:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'ایک کار $10\,\mathrm{s}$ میں $150\,\mathrm{m}$ طے کرتی ہے۔ اس کی اوسط رفتار ہے:', options_ur = '["$15\\,\\mathrm{m/s}$","$1500\\,\\mathrm{m/s}$","$0.067\\,\\mathrm{m/s}$","$140\\,\\mathrm{m/s}$"]'::jsonb, answer_key_ur = '$15\,\mathrm{m/s}$' WHERE stem_en = 'A car travels $150\,\mathrm{m}$ in $10\,\mathrm{s}$. Its average speed is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$15\,\mathrm{m/s}$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'A car travels $150\,\mathrm{m}$ in $10\,\mathrm{s}$. Its average speed is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'ثقلی مخفی توانائی کا کلیہ ہے:', options_ur = '["$\\frac{1}{2}mv^2$","$mgh$","$Fd$","$\\frac{1}{2}kx^2$"]'::jsonb, answer_key_ur = '$mgh$' WHERE stem_en = 'Gravitational potential energy is given by:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$mgh$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'Gravitational potential energy is given by:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = '$2\,\mathrm{kg}$ کمیت کو $5\,\mathrm{m}$ اٹھایا گیا۔ $g = 10\,\mathrm{m/s^2}$ لیتے ہوئے ثقلی مخفی توانائی میں اضافہ ہے:', options_ur = '["$10\\,\\mathrm{J}$","$50\\,\\mathrm{J}$","$100\\,\\mathrm{J}$","$20\\,\\mathrm{J}$"]'::jsonb, answer_key_ur = '$100\,\mathrm{J}$' WHERE stem_en = 'A $2\,\mathrm{kg}$ mass is lifted through $5\,\mathrm{m}$. Taking $g = 10\,\mathrm{m/s^2}$, the gain in GPE is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '$100\,\mathrm{J}$', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'A $2\,\mathrm{kg}$ mass is lifted through $5\,\mathrm{m}$. Taking $g = 10\,\mathrm{m/s^2}$, the gain in GPE is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'غیر جانبدار محلول کا پی ایچ ہے:', options_ur = '["0","7","14","1"]'::jsonb, answer_key_ur = '7' WHERE stem_en = 'The pH of a neutral solution is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = '7', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'The pH of a neutral solution is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');
UPDATE questions SET stem_ur = 'لمبائی کی ایس آئی اکائی ہے:', options_ur = '["سینٹی میٹر","میٹر","کلومیٹر","ملی میٹر"]'::jsonb, answer_key_ur = 'میٹر' WHERE stem_en = 'The SI unit of length is:' AND question_type = 'mcq' AND (stem_ur IS NULL OR btrim(stem_ur) = '');
UPDATE question_answers qa SET answer_key_ur = 'میٹر', updated_at = now() FROM questions q WHERE qa.question_id = q.id AND q.stem_en = 'The SI unit of length is:' AND (qa.answer_key_ur IS NULL OR btrim(qa.answer_key_ur) = '');

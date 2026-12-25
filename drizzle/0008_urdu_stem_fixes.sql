-- Idempotent Urdu stem fixes for an existing local database.
-- Question ids stay the same, so saved papers and question_answers remain linked.

UPDATE questions
SET stem_ur = '$x^2 - 9$ کے اجزائے ضربی کیا ہیں؟'
WHERE stem_en = 'The factors of $x^2 - 9$ are:';

UPDATE questions
SET stem_ur = '$7\,\mathrm{cm}$ رداس والے دائرے کا محیط معلوم کریں۔ $\pi = \frac{22}{7}$ استعمال کریں۔',
    answer_key_ur = '$C = 2\pi r = 44\,\mathrm{cm}$'
WHERE stem_en = 'Find the circumference of a circle of radius $7\,\mathrm{cm}$. Use $\pi = \frac{22}{7}$.';

UPDATE questions
SET stem_ur = 'طول موج، تعدد اور آواز کی رفتار کی وضاحت کریں۔',
    answer_key_ur = 'v = f λ'
WHERE stem_en = 'Explain the terms wavelength, frequency and speed of sound.';

UPDATE questions
SET stem_ur = 'آرہینیس کے مطابق اساس کی تعریف کریں۔',
    answer_key_ur = 'وہ مادہ جو پانی میں OH- آئن پیدا کرے۔'
WHERE stem_en = 'Define a base according to Arrhenius.';

UPDATE questions
SET stem_ur = 'اسکیلر اور ویکٹر مقداروں میں امتیاز کریں۔',
    answer_key_ur = 'غیر سمتی مقدار میں صرف مقدار ہوتی ہے؛ سمتی مقدار میں مقدار اور سمت دونوں ہوتی ہیں۔'
WHERE stem_en = 'Distinguish between scalar and vector quantities.';

UPDATE questions
SET stem_ur = 'کام، حرکی توانائی اور طاقت کی تعریف کریں اور ان کی ایس آئی اکائیاں لکھیں۔',
    answer_key_ur = 'کام = F d، حرکی توانائی = 1/2 mv^2، طاقت = کام/وقت۔'
WHERE stem_en = 'Define work, kinetic energy and power, and write their SI units.';

UPDATE question_answers qa
SET answer_key_ur = q.answer_key_ur, updated_at = now()
FROM questions q
WHERE qa.question_id = q.id
  AND q.stem_en IN (
    'Find the circumference of a circle of radius $7\,\mathrm{cm}$. Use $\pi = \frac{22}{7}$.',
    'Explain the terms wavelength, frequency and speed of sound.',
    'Define a base according to Arrhenius.',
    'Distinguish between scalar and vector quantities.',
    'Define work, kinetic energy and power, and write their SI units.'
  );

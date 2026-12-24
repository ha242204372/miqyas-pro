import { and, eq, inArray } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import {
  chapters,
  curricula,
  grades,
  mockAnswers,
  mockExamQuestions,
  paperQuestions,
  questionAnswers,
  questions,
  subjects,
} from "./schema";

type Db = ReturnType<typeof drizzle>;
type QType = "mcq" | "short" | "long";

type SeedQuestion = {
  grade: string;
  subject: string;
  chapterSlug: string;
  questionType: QType;
  marks: number;
  difficulty: "easy" | "medium" | "hard";
  stemEn: string;
  stemUr: string;
  optionsEn?: string[];
  optionsUr?: string[];
  correctOptionIndex?: number;
  answerKeyEn: string;
  answerKeyUr: string;
  explanationEn: string;
  explanationUr: string;
};

type Concept = {
  chapterSlug: string;
  termEn: string;
  termUr: string;
  factEn: string;
  factUr: string;
  wrongEn: [string, string, string];
  wrongUr: [string, string, string];
};

const LETTERS = ["A", "B", "C", "D"] as const;

const QUOTAS: Record<string, { mcq: number; short: number; long: number }> = {
  "9:biology": { mcq: 0, short: 28, long: 8 },
  "9:physics": { mcq: 12, short: 24, long: 9 },
  "9:chemistry": { mcq: 12, short: 24, long: 6 },
  "9:mathematics": { mcq: 15, short: 27, long: 12 },
  "9:computer-science": { mcq: 12, short: 18, long: 4 },
  "10:biology": { mcq: 12, short: 24, long: 6 },
  "10:physics": { mcq: 12, short: 24, long: 12 },
  "10:chemistry": { mcq: 12, short: 24, long: 6 },
  "10:mathematics": { mcq: 15, short: 27, long: 6 },
  "10:computer-science": { mcq: 10, short: 18, long: 4 },
  "11:biology": { mcq: 17, short: 33, long: 10 },
  "11:physics": { mcq: 17, short: 33, long: 12 },
  "11:chemistry": { mcq: 17, short: 33, long: 10 },
  "11:mathematics": { mcq: 20, short: 37, long: 12 },
  "11:computer-science": { mcq: 15, short: 27, long: 5 },
  "12:biology": { mcq: 17, short: 33, long: 10 },
  "12:physics": { mcq: 17, short: 33, long: 9 },
  "12:chemistry": { mcq: 17, short: 33, long: 10 },
  "12:mathematics": { mcq: 20, short: 37, long: 10 },
  "12:computer-science": { mcq: 15, short: 27, long: 5 },
};

function rotateOptions(correctEn: string, correctUr: string, wrongEn: string[], wrongUr: string[], shift: number) {
  const optionsEn = [correctEn, ...wrongEn];
  const optionsUr = [correctUr, ...wrongUr];
  const index = shift % 4;
  const rotatedEn = [...optionsEn.slice(index), ...optionsEn.slice(0, index)];
  const rotatedUr = [...optionsUr.slice(index), ...optionsUr.slice(0, index)];
  return { optionsEn: rotatedEn, optionsUr: rotatedUr, correctOptionIndex: (4 - index) % 4 };
}

function questionsFromConcepts(grade: string, subject: string, concepts: Concept[], quota: { mcq: number; short: number; long: number }) {
  const out: SeedQuestion[] = [];
  const difficulties: Array<"easy" | "medium" | "hard"> = ["easy", "medium", "hard"];
  const take = (count: number, build: (concept: Concept, index: number) => SeedQuestion) => {
    for (let i = 0; i < count; i += 1) {
      const concept = concepts[i % concepts.length];
      out.push(build(concept, i));
    }
  };

  take(quota.mcq, (concept, index) => {
    const variant = index % 3;
    const cycle = Math.floor(index / Math.max(concepts.length, 1));
    const stemEn =
      (variant === 0
        ? `Which statement about ${concept.termEn} is correct?`
        : variant === 1
          ? `${concept.termEn} is best described as:`
          : `Choose the correct statement for ${concept.termEn}.`) + (cycle ? ` Use set ${cycle + 1} of this chapter.` : "");
    const stemUr =
      (variant === 0
        ? `${concept.termUr} کے بارے میں کون سا بیان درست ہے؟`
        : variant === 1
          ? `${concept.termUr} کی درست تعریف کون سی ہے؟`
          : `${concept.termUr} کے لیے درست انتخاب کریں۔`) + (cycle ? ` اس باب کا سیٹ ${cycle + 1} استعمال کریں۔` : "");
    const rotated = rotateOptions(concept.factEn, concept.factUr, concept.wrongEn, concept.wrongUr, index);
    return {
      grade,
      subject,
      chapterSlug: concept.chapterSlug,
      questionType: "mcq",
      marks: 1,
      difficulty: difficulties[index % 3],
      stemEn,
      stemUr,
      optionsEn: rotated.optionsEn,
      optionsUr: rotated.optionsUr,
      correctOptionIndex: rotated.correctOptionIndex,
      answerKeyEn: concept.factEn,
      answerKeyUr: concept.factUr,
      explanationEn: concept.factEn,
      explanationUr: concept.factUr,
    };
  });

  take(quota.short, (concept, index) => {
    const variant = index % 3;
    const cycle = Math.floor(index / Math.max(concepts.length, 1));
    const stemEn =
      (variant === 0
        ? `Define ${concept.termEn} in one or two sentences.`
        : variant === 1
          ? `Write a short note on ${concept.termEn}.`
          : `State the main idea of ${concept.termEn} and give one supporting point.`) +
      (cycle ? ` Add one classroom example for set ${cycle + 1}.` : "");
    const stemUr =
      (variant === 0
        ? `${concept.termUr} کی ایک یا دو جملوں میں تعریف کریں۔`
        : variant === 1
          ? `${concept.termUr} پر مختصر نوٹ لکھیں۔`
          : `${concept.termUr} کا بنیادی تصور لکھیں اور ایک معاون نکتہ دیں۔`) +
      (cycle ? ` سیٹ ${cycle + 1} کے لیے ایک جماعتی مثال بھی دیں۔` : "");
    return {
      grade,
      subject,
      chapterSlug: concept.chapterSlug,
      questionType: "short",
      marks: 2,
      difficulty: difficulties[index % 3],
      stemEn,
      stemUr,
      answerKeyEn: concept.factEn,
      answerKeyUr: concept.factUr,
      explanationEn: `Award marks for the definition and one accurate supporting point about ${concept.termEn}.`,
      explanationUr: `${concept.termUr} کی درست تعریف اور ایک صحیح نکتہ پر نمبر دیں۔`,
    };
  });

  take(quota.long, (concept, index) => {
    const cycle = Math.floor(index / Math.max(concepts.length, 1));
    const stemEn =
      `Explain ${concept.termEn} in detail. Include the definition, two key points, and one example.` +
      (cycle ? ` This is long-question set ${cycle + 1} for the chapter.` : "");
    const stemUr =
      `${concept.termUr} کی تفصیل سے وضاحت کریں۔ تعریف، دو اہم نکات اور ایک مثال شامل کریں۔` +
      (cycle ? ` یہ اس باب کے طویل سوالات کا سیٹ ${cycle + 1} ہے۔` : "");
    return {
      grade,
      subject,
      chapterSlug: concept.chapterSlug,
      questionType: "long",
      marks: index % 2 === 0 ? 5 : 4,
      difficulty: difficulties[index % 3],
      stemEn,
      stemUr,
      answerKeyEn: `${concept.factEn} A complete answer defines the idea, adds two accurate points, and gives one relevant example.`,
      answerKeyUr: `${concept.factUr} مکمل جواب میں تعریف، دو درست نکات اور ایک متعلقہ مثال ہونی چاہیے۔`,
      explanationEn: `Mark the definition, two scientific points, and one valid example for ${concept.termEn}.`,
      explanationUr: `${concept.termUr} کی تعریف، دو سائنسی نکات اور ایک درست مثال پر نمبر دیں۔`,
    };
  });

  return out;
}

function c(
  chapterSlug: string,
  termEn: string,
  termUr: string,
  factEn: string,
  factUr: string,
  wrongEn: [string, string, string],
  wrongUr: [string, string, string],
): Concept {
  return { chapterSlug, termEn, termUr, factEn, factUr, wrongEn, wrongUr };
}

const BIO9_SHORT_LONG: SeedQuestion[] = [
  ["the-science-of-biology", "short", "Define biology and name its two main study areas in Class 9.", "حیاتیات کی تعریف کریں اور جماعت نہم کے دو بنیادی مطالعہ جاتی شعبے لکھیں۔", "Biology is the scientific study of living organisms. Class 9 focuses on the nature of biology and its branches such as botany and zoology.", "حیاتیات جانداروں کا سائنسی مطالعہ ہے۔ جماعت نہم میں حیاتیات کی نوعیت اور نباتیات و حیوانیات جیسی شاخیں زیر بحث آتی ہیں۔"],
  ["the-science-of-biology", "short", "What is a hypothesis in the biological method?", "حیاتیاتی طریقہ کار میں مفروضہ کیا ہوتا ہے؟", "A hypothesis is a testable statement that proposes a possible explanation for an observation.", "مفروضہ ایک قابل آزمائش بیان ہے جو مشاہدے کی ممکنہ وضاحت پیش کرتا ہے۔"],
  ["the-science-of-biology", "short", "Differentiate between botany and zoology.", "نباتیات اور حیوانیات میں فرق لکھیں۔", "Botany is the study of plants. Zoology is the study of animals.", "نباتیات پودوں کا مطالعہ ہے جبکہ حیوانیات جانوروں کا مطالعہ ہے۔"],
  ["biodiversity", "short", "What is biodiversity?", "حیاتیاتی تنوع کیا ہے؟", "Biodiversity is the variety of living organisms in a habitat, including species, genetic, and ecosystem diversity.", "حیاتیاتی تنوع کسی مسکن میں جانداروں کی اقسام ہے، جس میں انواع، جینیاتی اور ماحولیاتی تنوع شامل ہیں۔"],
  ["biodiversity", "short", "Why is classification useful in biology?", "حیاتیات میں درجہ بندی کیوں مفید ہے؟", "Classification groups organisms by shared features so they can be identified, named, and studied systematically.", "درجہ بندی جانداروں کو مشترک خصوصیات کی بنیاد پر گروہوں میں رکھتی ہے تاکہ انہیں پہچانا، نام دیا اور منظم طریقے سے پڑھا جا سکے۔"],
  ["biodiversity", "short", "Write the binomial name format with one example.", "دو اسمی نام کا طریقہ ایک مثال کے ساتھ لکھیں۔", "A binomial name has two parts: genus and species, for example Homo sapiens. The genus starts with a capital letter.", "دو اسمی نام کے دو حصے ہوتے ہیں: جنس اور نوع، مثلاً Homo sapiens۔ جنس کا پہلا حرف بڑا ہوتا ہے۔"],
  ["the-cell", "short", "What is a cell?", "خلیہ کیا ہے؟", "A cell is the basic structural and functional unit of life.", "خلیہ زندگی کی بنیادی ساختی اور فعلی اکائی ہے۔"],
  ["the-cell", "short", "State one difference between a plant cell and an animal cell.", "نباتاتی اور حیوانی خلیے میں ایک فرق لکھیں۔", "A plant cell has a cell wall and chloroplasts, while an animal cell lacks both.", "نباتاتی خلیے میں خلوی دیوار اور کلوروپلاسٹ ہوتے ہیں، جبکہ حیوانی خلیے میں یہ دونوں نہیں ہوتے۔"],
  ["the-cell", "short", "What is the function of the nucleus?", "مرکزے کا کام کیا ہے؟", "The nucleus stores genetic material and controls cell activities.", "مرکزہ جینیاتی مادہ محفوظ رکھتا ہے اور خلیے کی سرگرمیوں کو کنٹرول کرتا ہے۔"],
  ["cell-cycle", "short", "What is the cell cycle?", "خلوی دور کیا ہے؟", "The cell cycle is the ordered series of events from the formation of a cell to its division into daughter cells.", "خلوی دور وہ منظم مراحل ہیں جو خلیے کی تشکیل سے لے کر اس کی تقسیم تک جاری رہتے ہیں۔"],
  ["cell-cycle", "short", "Name the two main stages of the cell cycle.", "خلوی دور کے دو بنیادی مراحل کے نام لکھیں۔", "The two main stages are interphase and the mitotic phase.", "دو بنیادی مراحل بین الطوری مرحلہ اور تقسیمی مرحلہ ہیں۔"],
  ["tissues-organs-and-organ-system", "short", "Define a tissue.", "نسیج کی تعریف کریں۔", "A tissue is a group of similar cells that work together to perform a specific function.", "نسیج مشابہ خلیوں کا گروہ ہے جو مل کر ایک مخصوص کام کرتا ہے۔"],
  ["tissues-organs-and-organ-system", "short", "What is an organ system? Give one example.", "عضوی نظام کیا ہے؟ ایک مثال دیں۔", "An organ system is a group of organs working together, such as the digestive system.", "عضوی نظام اعضاء کا وہ گروہ ہے جو مل کر کام کرتا ہے، جیسے نظام انہضام۔"],
  ["biomolecules", "short", "Name the four major classes of biomolecules.", "حیاتی سالمات کی چار بڑی اقسام کے نام لکھیں۔", "The four major classes are carbohydrates, proteins, lipids, and nucleic acids.", "چار بڑی اقسام کاربوہائیڈریٹس، پروٹینز، لپڈز اور نیوکلک ایسڈز ہیں۔"],
  ["biomolecules", "short", "What is the role of carbohydrates in the body?", "جسم میں کاربوہائیڈریٹس کا کردار کیا ہے؟", "Carbohydrates are a main source of energy and also provide structural support in plants as cellulose.", "کاربوہائیڈریٹس توانائی کا اہم ذریعہ ہیں اور پودوں میں سیلولوز کی صورت ساختی سہارا بھی دیتے ہیں۔"],
  ["enzymes", "short", "Define an enzyme.", "خامرے کی تعریف کریں۔", "An enzyme is a biological catalyst, usually a protein, that speeds up a biochemical reaction without being consumed.", "خامره حیاتی عمل انگیز ہے، عموماً پروٹین، جو حیاتی کیمیائی تعامل کو تیز کرتا ہے اور خود خرچ نہیں ہوتا۔"],
  ["enzymes", "short", "What is the active site of an enzyme?", "خامرے کا فعال مقام کیا ہے؟", "The active site is the region of an enzyme where the substrate binds and the reaction occurs.", "فعال مقام خامرے کا وہ حصہ ہے جہاں تعامل کار جڑتا ہے اور تعامل ہوتا ہے۔"],
  ["bioenergetics", "short", "Write the word equation for photosynthesis.", "ضیائی تالیف کی لفظی مساوات لکھیں۔", "Carbon dioxide + water, in the presence of light and chlorophyll, produces glucose and oxygen.", "کاربن ڈائی آکسائیڈ + پانی، روشنی اور کلوروفل کی موجودگی میں، گلوکوز اور آکسیجن بناتے ہیں۔"],
  ["bioenergetics", "short", "What is cellular respiration?", "خلوی تنفس کیا ہے؟", "Cellular respiration is the process in which cells release energy from food, usually glucose, often using oxygen.", "خلوی تنفس وہ عمل ہے جس میں خلیے خوراک، عموماً گلوکوز، سے توانائی خارج کرتے ہیں اور اکثر آکسیجن استعمال کرتے ہیں۔"],
  ["plant-physiology", "short", "What is transpiration?", "عمل تبخیر کیا ہے؟", "Transpiration is the loss of water vapour from aerial parts of a plant, mainly through stomata.", "عمل تبخیر پودے کے ہوائی حصوں، زیادہ تر مساموں، سے آبی بخارات کا اخراج ہے۔"],
  ["plant-physiology", "short", "State one function of xylem.", "زائلم کا ایک کام لکھیں۔", "Xylem transports water and mineral salts from roots to the rest of the plant.", "زائلم جڑوں سے پانی اور معدنی نمکیات پودے کے باقی حصوں تک پہنچاتا ہے۔"],
  ["reproduction-in-plants", "short", "Differentiate between sexual and asexual reproduction in plants.", "پودوں میں جنسی اور غیر جنسی تولید میں فرق لکھیں۔", "Asexual reproduction produces offspring from one parent without gametes. Sexual reproduction involves fusion of male and female gametes.", "غیر جنسی تولید میں ایک والدین سے بغیر گیمیٹس کے اولاد بنتی ہے۔ جنسی تولید میں نر اور مادہ گیمیٹس کا ملاپ ہوتا ہے۔"],
  ["reproduction-in-plants", "short", "What is pollination?", "زیرگی کیا ہے؟", "Pollination is the transfer of pollen grains from the anther to the stigma.", "زیرگی زیرہ دانوں کا زیرہ خانے سے سٹگما تک منتقل ہونا ہے۔"],
  ["biostatistics", "short", "What is a mean in biostatistics?", "حیاتی شماریات میں اوسط کیا ہے؟", "The mean is the sum of all observations divided by the number of observations.", "اوسط تمام مشاہدات کے مجموعے کو مشاہدات کی تعداد پر تقسیم کرنے سے حاصل ہوتی ہے۔"],
  ["biostatistics", "short", "Why do biologists use sampling?", "ماہرین حیاتیات نمونہ بندی کیوں کرتے ہیں؟", "Sampling lets scientists study a representative part of a population when the whole population is too large to measure.", "جب پوری آبادی بہت بڑی ہو تو نمونہ بندی سائنسدانوں کو آبادی کے نمائندہ حصے کا مطالعہ کرنے دیتی ہے۔"],
  ["glossary", "short", "What does the term organism mean?", "اصطلاح جاندار کا کیا مطلب ہے؟", "An organism is a living individual that can carry out life processes such as nutrition, respiration, and reproduction.", "جاندار وہ زندہ فرد ہے جو تغذیہ، تنفس اور تولید جیسے حیاتی اعمال انجام دے سکے۔"],
  ["the-science-of-biology", "short", "What is a controlled experiment?", "کنٹرول شدہ تجربہ کیا ہوتا ہے؟", "A controlled experiment changes one variable at a time and keeps other conditions the same so the result can be compared fairly.", "کنٹرول شدہ تجربے میں ایک وقت میں ایک متغیر بدلا جاتا ہے اور باقی حالات یکساں رکھے جاتے ہیں تاکہ نتیجہ منصفانہ طور پر موازنہ ہو سکے۔"],
  ["enzymes", "short", "How does temperature affect enzyme activity?", "درجہ حرارت خامرے کی کارکردگی کو کیسے متاثر کرتا ہے؟", "Enzyme activity rises up to an optimum temperature and then falls because high temperature denatures the enzyme.", "خامرے کی کارکردگی موزوں درجہ حرارت تک بڑھتی ہے اور پھر کم ہو جاتی ہے کیونکہ زیادہ حرارت خامرے کی ساخت بگاڑ دیتی ہے۔"],
  ["the-science-of-biology", "long", "Explain the biological method. Describe observation, hypothesis, experimentation, and conclusion with one school-lab example.", "حیاتیاتی طریقہ کار کی وضاحت کریں۔ مشاہدہ، مفروضہ، تجربہ اور نتیجہ ایک اسکول لیب کی مثال کے ساتھ بیان کریں۔", "The biological method starts with an observation and a testable hypothesis. A controlled experiment tests the hypothesis, and the conclusion accepts or rejects it. Example: testing whether light is needed for photosynthesis by comparing a covered leaf with an uncovered leaf.", "حیاتیاتی طریقہ کار مشاہدے اور قابل آزمائش مفروضے سے شروع ہوتا ہے۔ کنٹرول شدہ تجربہ مفروضے کو آزماتا ہے اور نتیجہ اسے قبول یا رد کرتا ہے۔ مثال: ایک پتے کو ڈھانپ کر اور دوسرے کو کھلا رکھ کر دیکھنا کہ ضیائی تالیف کے لیے روشنی ضروری ہے یا نہیں۔"],
  ["biodiversity", "long", "Explain biodiversity and the importance of classification. Describe the binomial system with one example.", "حیاتیاتی تنوع اور درجہ بندی کی اہمیت بیان کریں۔ دو اسمی نظام ایک مثال کے ساتھ لکھیں۔", "Biodiversity is the variety of life. Classification organizes organisms by shared characters. The binomial system gives each species a two-part Latin name, such as Allium cepa for onion, so scientists worldwide can identify it.", "حیاتیاتی تنوع زندگی کی اقسام ہے۔ درجہ بندی جانداروں کو مشترک صفات کے مطابق منظم کرتی ہے۔ دو اسمی نظام ہر نوع کو دو حصوں والا لاطینی نام دیتا ہے، جیسے پیاز کے لیے Allium cepa، تاکہ دنیا بھر کے سائنسدان اسے پہچان سکیں۔"],
  ["the-cell", "long", "Describe the structure of a generalized plant cell. Mention the cell wall, nucleus, chloroplast, and vacuole.", "ایک عمومی نباتاتی خلیے کی ساخت بیان کریں۔ خلوی دیوار، مرکزہ، کلوروپلاسٹ اور ویکیول کا ذکر کریں۔", "A plant cell has a cellulose cell wall for support, a nucleus that controls activities, chloroplasts for photosynthesis, and a large vacuole that stores cell sap and maintains turgor.", "نباتاتی خلیے میں سہارے کے لیے سیلولوز کی خلوی دیوار، سرگرمیاں کنٹرول کرنے والا مرکزہ، ضیائی تالیف کے لیے کلوروپلاسٹ، اور خلوی رس جمع کر کے تناؤ برقرار رکھنے والا بڑا ویکیول ہوتا ہے۔"],
  ["biomolecules", "long", "Explain carbohydrates, proteins, and lipids. Give one role of each in living organisms.", "کاربوہائیڈریٹس، پروٹینز اور لپڈز کی وضاحت کریں۔ جانداروں میں ہر ایک کا ایک کردار لکھیں۔", "Carbohydrates provide energy and plant structure. Proteins build enzymes, muscles, and other cell structures. Lipids store energy and form cell membranes.", "کاربوہائیڈریٹس توانائی اور پودوں کی ساخت دیتے ہیں۔ پروٹینز خامرے، عضلات اور خلوی ساختیں بناتے ہیں۔ لپڈز توانائی ذخیرہ کرتے ہیں اور خلوی جھلیاں بناتے ہیں۔"],
  ["enzymes", "long", "Explain enzyme action using the lock-and-key idea. Discuss the effect of temperature and pH.", "تالے اور چابی کے تصور سے خامرے کے عمل کی وضاحت کریں۔ درجہ حرارت اور پی ایچ کے اثر پر بحث کریں۔", "The substrate fits the enzyme active site like a key in a lock, forming an enzyme-substrate complex. Each enzyme works best at an optimum temperature and pH; extreme values denature it and reduce activity.", "تعامل کار خامرے کے فعال مقام میں تالے کی چابی کی طرح فٹ ہوتا ہے اور خامره تعامل کار مرکب بناتا ہے۔ ہر خامره موزوں درجہ حرارت اور پی ایچ پر بہترین کام کرتا ہے؛ انتہائی اقدار اسے بگاڑ کر کارکردگی کم کر دیتی ہیں۔"],
  ["bioenergetics", "long", "Compare photosynthesis and respiration. Include the raw materials, products, and the role of each process.", "ضیائی تالیف اور تنفس کا موازنہ کریں۔ خام مال، حاصلات اور ہر عمل کا کردار شامل کریں۔", "Photosynthesis uses carbon dioxide, water, and light to make glucose and oxygen, storing energy in food. Respiration breaks down glucose to release energy, producing carbon dioxide and water when oxygen is used.", "ضیائی تالیف کاربن ڈائی آکسائیڈ، پانی اور روشنی سے گلوکوز اور آکسیجن بناتی ہے اور خوراک میں توانائی محفوظ کرتی ہے۔ تنفس گلوکوز توڑ کر توانائی خارج کرتا ہے اور آکسیجن استعمال ہونے پر کاربن ڈائی آکسائیڈ اور پانی بناتا ہے۔"],
  ["plant-physiology", "long", "Explain transport in plants. Describe the roles of xylem, phloem, and transpiration.", "پودوں میں نقل و حمل کی وضاحت کریں۔ زائلم، فلوئم اور عمل تبخیر کے کردار بیان کریں۔", "Xylem carries water and minerals upward from the roots. Phloem transports prepared food from leaves to other parts. Transpiration pull helps move water through xylem and cools the plant.", "زائلم جڑوں سے پانی اور معدنیات اوپر لے جاتا ہے۔ فلوئم تیار خوراک پتوں سے دوسرے حصوں تک پہنچاتا ہے۔ عمل تبخیر کا کھنچاؤ زائلم میں پانی کی حرکت میں مدد دیتا ہے اور پودے کو ٹھنڈا رکھتا ہے۔"],
  ["reproduction-in-plants", "long", "Describe sexual reproduction in flowering plants from pollination to seed formation.", "پھول دار پودوں میں زیرگی سے بیج بننے تک جنسی تولید بیان کریں۔", "Pollination transfers pollen to the stigma. A pollen tube carries male gametes to the ovule, fertilization forms a zygote, the ovule becomes a seed, and the ovary becomes a fruit.", "زیرگی زیرہ سٹگما تک پہنچاتی ہے۔ زیرہ نالی نر گیمیٹس بیضہ دان تک لے جاتی ہے، بار آوری سے زائگوٹ بنتا ہے، بیضہ بیج بنتا ہے اور بیضہ دان پھل بنتا ہے۔"],
].map((row) => ({
  grade: "9",
  subject: "biology",
  chapterSlug: row[0],
  questionType: row[1] as QType,
  marks: row[1] === "long" ? 5 : 2,
  difficulty: "medium" as const,
  stemEn: row[2],
  stemUr: row[3],
  answerKeyEn: row[4],
  answerKeyUr: row[5],
  explanationEn: row[4],
  explanationUr: row[5],
}));

const BANKS: Record<string, Concept[]> = {
  "9:physics": [
    c("physical-quantities-measurements", "physical quantity", "طبعی مقدار", "A physical quantity has a magnitude and a unit, such as length measured in metres.", "طبعی مقدار کی ایک مقدار اور ایک اکائی ہوتی ہے، جیسے لمبائی میٹر میں ناپی جاتی ہے۔", ["A physical quantity has no unit.", "Only time is a physical quantity.", "Physical quantities cannot be measured."], ["طبعی مقدار کی کوئی اکائی نہیں ہوتی۔", "صرف وقت طبعی مقدار ہے۔", "طبعی مقداریں ناپی نہیں جا سکتیں۔"]),
    c("kinematics", "velocity", "سمتی رفتار", "Velocity is the rate of change of displacement and is a vector quantity. Its SI unit is $\\mathrm{m\\,s^{-1}}$.", "سمتی رفتار نقل مکانی کی تبدیلی کی شرح ہے اور سمتی مقدار ہے۔ اس کی ایس آئی اکائی $\\mathrm{m\\,s^{-1}}$ ہے۔", ["Velocity is always equal to distance.", "Velocity has no direction.", "Velocity is measured in newtons."], ["سمتی رفتار ہمیشہ فاصلے کے برابر ہوتی ہے۔", "سمتی رفتار کی کوئی سمت نہیں ہوتی۔", "سمتی رفتار نیوٹن میں ناپی جاتی ہے۔"]),
    c("dynamics", "Newton's second law", "نیوٹن کا دوسرا قانون", "Newton's second law states that force equals mass times acceleration: $F = ma$.", "نیوٹن کا دوسرا قانون کہتا ہے کہ قوت کمیت اور اسراع کا حاصل ضرب ہے: $F = ma$۔", ["Force equals mass divided by acceleration.", "Force is independent of mass.", "Force is measured in joules."], ["قوت کمیت تقسیم اسراع ہے۔", "قوت کمیت سے آزاد ہے۔", "قوت جول میں ناپی جاتی ہے۔"]),
    c("turning-effects-of-force", "moment of a force", "قوت کا معیار اثر", "The moment of a force is force multiplied by the perpendicular distance from the pivot: $\\tau = Fd$.", "قوت کا معیار اثر قوت اور محور سے عمودی فاصلے کا حاصل ضرب ہے: $\\tau = Fd$۔", ["Moment equals force plus distance.", "Moment has no unit.", "Moment is the same as speed."], ["معیار اثر قوت جمع فاصلہ ہے۔", "معیار اثر کی کوئی اکائی نہیں۔", "معیار اثر رفتار کے برابر ہے۔"]),
    c("work-energy-and-power", "kinetic energy", "حرکی توانائی", "Kinetic energy is the energy of a moving body: $E_k = \\frac{1}{2}mv^2$.", "حرکی توانائی حرکت کرتے جسم کی توانائی ہے: $E_k = \\frac{1}{2}mv^2$۔", ["Kinetic energy depends only on height.", "Kinetic energy is measured in newtons.", "A body at rest has maximum kinetic energy."], ["حرکی توانائی صرف اونچائی پر منحصر ہے۔", "حرکی توانائی نیوٹن میں ناپی جاتی ہے۔", "ساکن جسم کی حرکی توانائی زیادہ سے زیادہ ہوتی ہے۔"]),
    c("mechanical-properties-of-matter", "density", "کثافت", "Density is mass per unit volume: $\\rho = m/V$. Its SI unit is $\\mathrm{kg\\,m^{-3}}$.", "کثافت فی اکائی حجم کمیت ہے: $\\rho = m/V$۔ اس کی ایس آئی اکائی $\\mathrm{kg\\,m^{-3}}$ ہے۔", ["Density is volume per unit mass.", "Density is measured in newtons.", "Density does not depend on mass."], ["کثافت فی اکائی کمیت حجم ہے۔", "کثافت نیوٹن میں ناپی جاتی ہے۔", "کثافت کمیت پر منحصر نہیں۔"]),
    c("thermal-properties-of-matter", "specific heat capacity", "خصوصی حرارتی گنجائش", "Specific heat capacity is the heat needed to raise the temperature of $1\\,\\mathrm{kg}$ of a substance by $1\\,\\mathrm{K}$.", "خصوصی حرارتی گنجائش وہ حرارت ہے جو کسی مادے کے $1\\,\\mathrm{kg}$ کا درجہ حرارت $1\\,\\mathrm{K}$ بڑھانے کے لیے درکار ہو۔", ["Specific heat is the same for all substances.", "Specific heat is measured in metres.", "Specific heat does not involve temperature."], ["تمام مادوں کی خصوصی حرارت ایک جیسی ہوتی ہے۔", "خصوصی حرارت میٹر میں ناپی جاتی ہے۔", "خصوصی حرارت کا درجہ حرارت سے تعلق نہیں۔"]),
    c("magnetism", "magnetic field", "مقناطیسی میدان", "A magnetic field is the region around a magnet where a magnetic force can be detected.", "مقناطیسی میدان مقناطیس کے گرد وہ علاقہ ہے جہاں مقناطیسی قوت محسوس کی جا سکے۔", ["A magnetic field exists only inside a magnet.", "Magnetic fields cannot affect iron.", "A magnetic field is a type of sound wave."], ["مقناطیسی میدان صرف مقناطیس کے اندر ہوتا ہے۔", "مقناطیسی میدان لوہے پر اثر نہیں کرتا۔", "مقناطیسی میدان آواز کی لہر ہے۔"]),
  ],
  "9:chemistry": [
    c("states-of-matter-and-phase-of-change", "states of matter", "مادے کی حالتیں", "Matter commonly exists as solid, liquid, or gas, and particles move more freely from solid to gas.", "مادہ عموماً ٹھوس، مائع یا گیس کی صورت میں ہوتا ہے، اور ذرات ٹھوس سے گیس کی طرف زیادہ آزادانہ حرکت کرتے ہیں۔", ["Matter has only one state.", "Gas particles do not move.", "A solid has no fixed shape or volume."], ["مادے کی صرف ایک حالت ہوتی ہے۔", "گیس کے ذرات حرکت نہیں کرتے۔", "ٹھوس کی کوئی معین شکل یا حجم نہیں ہوتا۔"]),
    c("atomic-structure", "atom", "ایٹم", "An atom has a nucleus containing protons and neutrons, with electrons around the nucleus.", "ایٹم کے مرکزے میں پروٹون اور نیوٹرون ہوتے ہیں اور الیکٹران مرکزے کے گرد ہوتے ہیں۔", ["An atom has no nucleus.", "Electrons are found only in the nucleus.", "Protons have a negative charge."], ["ایٹم کا کوئی مرکزہ نہیں ہوتا۔", "الیکٹران صرف مرکزے میں ہوتے ہیں۔", "پروٹون پر منفی چارج ہوتا ہے۔"]),
    c("chemical-bonding", "ionic bond", "آئینی بند", "An ionic bond forms when electrons are transferred from a metal atom to a non-metal atom.", "آئینی بند اس وقت بنتا ہے جب الیکٹران دھاتی ایٹم سے غیر دھاتی ایٹم کی طرف منتقل ہوں۔", ["An ionic bond shares electrons equally.", "Ionic bonds form only between two noble gases.", "Ionic compounds never dissolve."], ["آئینی بند میں الیکٹران برابر بانٹے جاتے ہیں۔", "آئینی بند صرف دو نوبل گیسوں کے درمیان بنتا ہے۔", "آئینی مرکبات کبھی حل نہیں ہوتے۔"]),
    c("stoichiometry", "mole", "مول", "One mole contains $6.02 \\times 10^{23}$ particles and has a mass equal to the molar mass in grams.", "ایک مول میں $6.02 \\times 10^{23}$ ذرات ہوتے ہیں اور اس کی کمیت گرام میں مولر کمیت کے برابر ہوتی ہے۔", ["One mole always weighs 1 gram.", "A mole is a unit of temperature.", "A mole contains only one particle."], ["ایک مول کا وزن ہمیشہ 1 گرام ہوتا ہے۔", "مول درجہ حرارت کی اکائی ہے۔", "مول میں صرف ایک ذرہ ہوتا ہے۔"]),
    c("energetics", "exothermic reaction", "حرارت زا تعامل", "An exothermic reaction releases heat to the surroundings, so the surroundings become warmer.", "حرارت زا تعامل ماحول کو حرارت دیتا ہے، اس لیے ماحول گرم ہو جاتا ہے۔", ["An exothermic reaction absorbs heat.", "Exothermic reactions never release energy.", "Exothermic means the reaction stops."], ["حرارت زا تعامل حرارت جذب کرتا ہے۔", "حرارت زا تعامل کبھی توانائی خارج نہیں کرتا۔", "حرارت زا کا مطلب تعامل کا رک جانا ہے۔"]),
    c("equilibria", "chemical equilibrium", "کیمیائی توازن", "At chemical equilibrium, the forward and reverse reaction rates are equal and concentrations stay constant.", "کیمیائی توازن پر آگے اور الٹ تعامل کی شرحیں برابر ہوتی ہیں اور ارتکاز مستقل رہتا ہے۔", ["Equilibrium means both reactions have stopped.", "At equilibrium concentrations become zero.", "Equilibrium occurs only in solids."], ["توازن کا مطلب دونوں تعامل رک گئے ہیں۔", "توازن پر ارتکاز صفر ہو جاتا ہے۔", "توازن صرف ٹھوس میں ہوتا ہے۔"]),
    c("acid-base-chemistry", "acid", "تیزاب", "An acid produces hydrogen ions in water and has a pH less than 7.", "تیزاب پانی میں ہائیڈروجن آئن پیدا کرتا ہے اور اس کا پی ایچ 7 سے کم ہوتا ہے۔", ["An acid has pH greater than 7.", "Acids produce only hydroxide ions.", "All acids are gases."], ["تیزاب کا پی ایچ 7 سے زیادہ ہوتا ہے۔", "تیزاب صرف ہائیڈرو آکسائیڈ آئن بناتے ہیں۔", "تمام تیزاب گیسیں ہیں۔"]),
    c("periodic-table-and-periodicity", "periodic table", "دوری جدول", "The periodic table arranges elements by increasing atomic number and repeating chemical properties.", "دوری جدول عناصر کو بڑھتے ہوئے ایٹمی نمبر اور دہرائی جانے والی کیمیائی خصوصیات کے مطابق ترتیب دیتا ہے۔", ["Elements are arranged only by colour.", "Atomic number decreases across a period.", "The periodic table contains only metals."], ["عناصر صرف رنگ کے مطابق ترتیب دیے جاتے ہیں۔", "پیریڈ میں ایٹمی نمبر کم ہوتا ہے۔", "دوری جدول میں صرف دھاتیں ہیں۔"]),
  ],
  "9:mathematics": [
    c("matrices", "matrix", "میٹرکس", "A matrix is a rectangular arrangement of numbers in rows and columns.", "میٹرکس قطاروں اور ستونوں میں اعداد کی مستطیل ترتیب ہے۔", ["A matrix must be a single number.", "A matrix has no rows.", "A matrix is always a circle."], ["میٹرکس صرف ایک عدد ہوتا ہے۔", "میٹرکس کی کوئی قطار نہیں ہوتی۔", "میٹرکس ہمیشہ دائرہ ہوتا ہے۔"]),
    c("real-numbers", "rational number", "ناطق عدد", "A rational number can be written as $p/q$ where $p$ and $q$ are integers and $q \\neq 0$.", "ناطق عدد کو $p/q$ کی صورت میں لکھا جا سکتا ہے جہاں $p$ اور $q$ صحیح اعداد ہوں اور $q \\neq 0$۔", ["A rational number cannot be a fraction.", "Every rational number is irrational.", "Zero cannot be rational."], ["ناطق عدد کسر نہیں ہو سکتا۔", "ہر ناطق عدد غیر ناطق ہوتا ہے۔", "صفر ناطق نہیں ہو سکتا۔"]),
    c("algebraic-expressions", "algebraic expression", "الجبری اظہار", "An algebraic expression combines variables, constants, and operations, such as $3x + 2$.", "الجبری اظہار متغیرات، مستقلات اور اعمال کا مجموعہ ہوتا ہے، جیسے $3x + 2$۔", ["An algebraic expression must contain an equals sign.", "An expression cannot have a variable.", "An expression is always a graph."], ["الجبری اظہار میں برابر کی علامت ضروری ہے۔", "اظہار میں متغیر نہیں ہو سکتا۔", "اظہار ہمیشہ گراف ہوتا ہے۔"]),
    c("sets-and-functions", "set", "سیٹ", "A set is a well-defined collection of distinct objects.", "سیٹ اشیاء کا واضح اور ممیز مجموعہ ہے۔", ["A set must contain repeated objects only.", "A set cannot be empty.", "A set is always infinite."], ["سیٹ میں صرف دہرائے گئے اجزاء ہوتے ہیں۔", "سیٹ خالی نہیں ہو سکتا۔", "سیٹ ہمیشہ لامحدود ہوتا ہے۔"]),
    c("factorization-and-algebraic-manipulation", "factorization", "اجزائے ضربی", "Factorization writes an expression as a product of its factors, such as $x^2 - 9 = (x-3)(x+3)$.", "اجزائے ضربی کسی اظہار کو اس کے عوامل کے حاصل ضرب کی صورت میں لکھتے ہیں، جیسے $x^2 - 9 = (x-3)(x+3)$۔", ["Factorization always adds terms.", "A prime number has many factors.", "Factorization removes all variables."], ["اجزائے ضربی ہمیشہ اجزاء جمع کرتے ہیں۔", "اولی عدد کے بہت سے عوامل ہوتے ہیں۔", "اجزائے ضربی تمام متغیرات ختم کر دیتے ہیں۔"]),
    c("linear-equations-and-inequalities", "linear equation", "خطی مساوات", "A linear equation in one variable has the form $ax + b = 0$ with $a \\neq 0$.", "ایک متغیر والی خطی مساوات کی صورت $ax + b = 0$ ہوتی ہے جہاں $a \\neq 0$۔", ["A linear equation must have degree 2.", "A linear equation has no solution.", "A linear equation cannot use x."], ["خطی مساوات کا درجہ 2 ہونا ضروری ہے۔", "خطی مساوات کا کوئی حل نہیں ہوتا۔", "خطی مساوات میں x استعمال نہیں ہو سکتا۔"]),
    c("trigonometry", "sine ratio", "سائن تناسب", "In a right triangle, $\\sin \\theta = \\frac{\\text{opposite}}{\\text{hypotenuse}}$.", "قائمہ مثلث میں $\\sin \\theta = \\frac{\\text{مقابل}}{\\text{وتر}}$۔", ["Sine is adjacent over opposite.", "Sine is defined only for circles.", "Sine of every angle is 1."], ["سائن متصل تقسیم مقابل ہے۔", "سائن صرف دائروں کے لیے ہے۔", "ہر زاویے کا سائن 1 ہوتا ہے۔"]),
    c("coordinate-geometry", "distance formula", "فاصلے کا کلیہ", "The distance between $(x_1,y_1)$ and $(x_2,y_2)$ is $\\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2}$.", "$(x_1,y_1)$ اور $(x_2,y_2)$ کے درمیان فاصلہ $\\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2}$ ہے۔", ["Distance is always $x_2 - x_1$.", "Distance cannot use a square root.", "Distance is measured only in degrees."], ["فاصلہ ہمیشہ $x_2 - x_1$ ہوتا ہے۔", "فاصلے میں جذر استعمال نہیں ہوتا۔", "فاصلہ صرف ڈگری میں ناپا جاتا ہے۔"]),
    c("probability", "probability", "احتمال", "The probability of an event is favourable outcomes divided by total possible outcomes, and it lies between 0 and 1.", "کسی واقعے کا احتمال موافق نتائج تقسیم کل ممکنہ نتائج ہے، اور یہ 0 اور 1 کے درمیان ہوتا ہے۔", ["Probability can be greater than 1.", "Probability is always negative.", "Probability ignores total outcomes."], ["احتمال 1 سے بڑا ہو سکتا ہے۔", "احتمال ہمیشہ منفی ہوتا ہے۔", "احتمال کل نتائج کو نظرانداز کرتا ہے۔"]),
  ],
  "9:computer-science": [
    c("chapter-1", "computer system", "کمپیوٹر نظام", "A computer system includes hardware, software, data, and users working together to process information.", "کمپیوٹر نظام میں ہارڈ ویئر، سافٹ ویئر، ڈیٹا اور صارف شامل ہوتے ہیں جو مل کر معلومات پر کارروائی کرتے ہیں۔", ["A computer system is only a monitor.", "Software is a physical device.", "Users are not part of a computer system."], ["کمپیوٹر نظام صرف مانیٹر ہے۔", "سافٹ ویئر ایک طبعی آلہ ہے۔", "صارف کمپیوٹر نظام کا حصہ نہیں۔"]),
    c("chapter-2", "input device", "ان پٹ آلہ", "An input device, such as a keyboard, sends data into the computer.", "ان پٹ آلہ، جیسے کی بورڈ، کمپیوٹر میں ڈیٹا بھیجتا ہے۔", ["A printer is an input device.", "Input devices only display results.", "A keyboard stores permanent files."], ["پرنٹر ان پٹ آلہ ہے۔", "ان پٹ آلات صرف نتائج دکھاتے ہیں۔", "کی بورڈ مستقل فائلیں محفوظ کرتا ہے۔"]),
    c("chapter-3", "operating system", "آپریٹنگ سسٹم", "An operating system manages hardware and software resources and provides a user interface.", "آپریٹنگ سسٹم ہارڈ ویئر اور سافٹ ویئر وسائل کا انتظام کرتا ہے اور صارف کو انٹرفیس دیتا ہے۔", ["An operating system is a type of printer.", "An operating system cannot run programs.", "An operating system is only a cable."], ["آپریٹنگ سسٹم پرنٹر کی قسم ہے۔", "آپریٹنگ سسٹم پروگرام نہیں چلا سکتا۔", "آپریٹنگ سسٹم صرف تار ہے۔"]),
    c("chapter-4", "algorithm", "الگورتھم", "An algorithm is a finite sequence of clear steps that solves a problem.", "الگورتھم واضح مراحل کا محدود سلسلہ ہے جو کسی مسئلے کو حل کرتا ہے۔", ["An algorithm never ends.", "An algorithm is a computer screen.", "An algorithm cannot solve problems."], ["الگورتھم کبھی ختم نہیں ہوتا۔", "الگورتھم کمپیوٹر اسکرین ہے۔", "الگورتھم مسائل حل نہیں کر سکتا۔"]),
    c("chapter-5", "flowchart", "فلو چارٹ", "A flowchart is a diagram that shows the steps of an algorithm using standard symbols.", "فلو چارٹ ایک خاکہ ہے جو معیاری علامات سے الگورتھم کے مراحل دکھاتا ہے۔", ["A flowchart is a type of keyboard.", "A flowchart cannot show decisions.", "A flowchart is written only in Urdu."], ["فلو چارٹ کی بورڈ کی قسم ہے۔", "فلو چارٹ فیصلے نہیں دکھا سکتا۔", "فلو چارٹ صرف اردو میں لکھا جاتا ہے۔"]),
    c("chapter-6", "binary number", "ثنائی عدد", "The binary number system uses only 0 and 1, and computers store data in binary form.", "ثنائی عددی نظام صرف 0 اور 1 استعمال کرتا ہے، اور کمپیوٹر ڈیٹا ثنائی صورت میں محفوظ کرتا ہے۔", ["Binary uses digits 0 to 9.", "Computers store data only as pictures.", "Binary cannot represent numbers."], ["ثنائی نظام 0 سے 9 ہندسے استعمال کرتا ہے۔", "کمپیوٹر ڈیٹا صرف تصویروں میں رکھتا ہے۔", "ثنائی نظام اعداد ظاہر نہیں کر سکتا۔"]),
    c("chapter-7", "spreadsheet", "اسپریڈ شیٹ", "A spreadsheet organizes data in rows and columns and can calculate values with formulas.", "اسپریڈ شیٹ ڈیٹا کو قطاروں اور ستونوں میں ترتیب دیتی ہے اور کلیوں سے حساب کر سکتی ہے۔", ["A spreadsheet cannot use formulas.", "A spreadsheet is a hardware chip.", "A spreadsheet has no cells."], ["اسپریڈ شیٹ کلیے استعمال نہیں کر سکتی۔", "اسپریڈ شیٹ ہارڈ ویئر چپ ہے۔", "اسپریڈ شیٹ میں سیل نہیں ہوتے۔"]),
    c("chapter-8", "computer network", "کمپیوٹر نیٹ ورک", "A computer network connects computers so they can share data and resources.", "کمپیوٹر نیٹ ورک کمپیوٹرز کو جوڑتا ہے تاکہ وہ ڈیٹا اور وسائل بانٹ سکیں۔", ["A network isolates every computer.", "A network is only a single keyboard.", "Networks cannot share files."], ["نیٹ ورک ہر کمپیوٹر کو الگ رکھتا ہے۔", "نیٹ ورک صرف ایک کی بورڈ ہے۔", "نیٹ ورک فائلیں نہیں بانٹ سکتا۔"]),
  ],
};

function genericBank(
  grade: string,
  subject: string,
  chaptersForSubject: { slug: string; nameEn: string; nameUr: string }[],
): Concept[] {
  return chaptersForSubject.map((chapter) => {
    const topic = chapter.nameEn;
    const topicUr = chapter.nameUr || chapter.nameEn;
    return c(
      chapter.slug,
      topic,
      topicUr,
      `${topic} is a core Class ${grade} ${subject.replace("-", " ")} topic. A board answer should define the idea, state one key rule or process, and use a correct example or formula where relevant.`,
      `${topicUr} جماعت ${grade} کا بنیادی موضوع ہے۔ بورڈ جواب میں تصور کی تعریف، ایک اہم اصول یا عمل، اور ضرورت ہو تو درست مثال یا کلیہ ہونا چاہیے۔`,
      [
        `${topic} is not part of the Class ${grade} syllabus.`,
        `${topic} has no definition or application.`,
        `${topic} is only a laboratory instrument.`,
      ],
      [
        `${topicUr} جماعت ${grade} کے نصاب کا حصہ نہیں۔`,
        `${topicUr} کی کوئی تعریف یا استعمال نہیں۔`,
        `${topicUr} صرف لیبارٹری کا آلہ ہے۔`,
      ],
    );
  });
}

async function resolveChapter(db: Db, gradeSlug: string, subjectSlug: string, chapterSlug: string) {
  const curriculum = (await db.select().from(curricula).where(eq(curricula.slug, "ptb")).limit(1))[0];
  if (!curriculum) throw new Error("PTB curriculum not found");
  const grade = (
    await db.select().from(grades).where(and(eq(grades.curriculumId, curriculum.id), eq(grades.slug, gradeSlug))).limit(1)
  )[0];
  if (!grade) throw new Error(`Grade ${gradeSlug} not found`);
  const subject = (
    await db.select().from(subjects).where(and(eq(subjects.gradeId, grade.id), eq(subjects.slug, subjectSlug))).limit(1)
  )[0];
  if (!subject) throw new Error(`Subject ${subjectSlug} not found for grade ${gradeSlug}`);
  const chapterRows = await db.select().from(chapters).where(eq(chapters.subjectId, subject.id));
  const chapter =
    chapterRows.find((row) => row.slug === chapterSlug) ??
    chapterRows.find((row) => row.smartSyllabusStatus !== "excluded") ??
    chapterRows[0];
  if (!chapter) throw new Error(`No chapter for ${gradeSlug} ${subjectSlug}`);
  return { curriculum, chapter };
}

async function upsertQuestion(db: Db, item: SeedQuestion) {
  const node = await resolveChapter(db, item.grade, item.subject, item.chapterSlug);
  const existing = (
    await db
      .select()
      .from(questions)
      .where(and(eq(questions.chapterId, node.chapter.id), eq(questions.stemEn, item.stemEn)))
      .limit(1)
  )[0];
  const values = {
    chapterId: node.chapter.id,
    curriculumId: node.curriculum.id,
    questionType: item.questionType,
    difficulty: item.difficulty,
    marks: item.marks,
    stemEn: item.stemEn,
    stemUr: item.stemUr,
    optionsEn: item.optionsEn ?? null,
    optionsUr: item.optionsUr ?? null,
    correctOptionIndex: item.correctOptionIndex ?? null,
    answerKeyEn: item.answerKeyEn,
    answerKeyUr: item.answerKeyUr,
    explanationEn: item.explanationEn,
    boardTag: "PTB",
    isCustom: false,
    syllabusTags: ["smart_syllabus_2027", `ptb-${item.grade}-${item.subject}`],
    smartSyllabusStatus: "included" as const,
    smartSyllabus2027: true,
  };
  const row = existing
    ? (await db.update(questions).set(values).where(eq(questions.id, existing.id)).returning())[0]
    : (await db.insert(questions).values(values).returning())[0];

  const answerValues = {
    questionId: row.id,
    correctOptionIndex: item.correctOptionIndex ?? null,
    correctOptionLetter: item.correctOptionIndex === undefined ? null : LETTERS[item.correctOptionIndex],
    answerKeyEn: item.answerKeyEn,
    answerKeyUr: item.answerKeyUr,
    explanationEn: item.explanationEn,
    explanationUr: item.explanationUr,
    updatedAt: new Date(),
  };
  const existingAnswer = (
    await db.select().from(questionAnswers).where(eq(questionAnswers.questionId, row.id)).limit(1)
  )[0];
  if (!existingAnswer) await db.insert(questionAnswers).values(answerValues);
  else await db.update(questionAnswers).set(answerValues).where(eq(questionAnswers.id, existingAnswer.id));
}

export async function seedPtbNineToTwelve(db: Db) {
  const curriculum = (await db.select().from(curricula).where(eq(curricula.slug, "ptb")).limit(1))[0];
  if (!curriculum) throw new Error("PTB curriculum not found");

  const bank: SeedQuestion[] = [...BIO9_SHORT_LONG];
  for (const [key, quota] of Object.entries(QUOTAS)) {
    if (key === "9:biology") continue;
    const [grade, subject] = key.split(":");
    let concepts = BANKS[key];
    if (!concepts) {
      const gradeRow = (
        await db.select().from(grades).where(and(eq(grades.curriculumId, curriculum.id), eq(grades.slug, grade))).limit(1)
      )[0];
      const subjectRow = gradeRow
        ? (
            await db
              .select()
              .from(subjects)
              .where(and(eq(subjects.gradeId, gradeRow.id), eq(subjects.slug, subject)))
              .limit(1)
          )[0]
        : undefined;
      const chapterRows = subjectRow
        ? (await db.select().from(chapters).where(eq(chapters.subjectId, subjectRow.id)))
            .filter((chapter) => chapter.smartSyllabusStatus !== "excluded")
            .sort((a, b) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug))
        : [];
      concepts = genericBank(
        grade,
        subject,
        chapterRows.map((chapter) => ({ slug: chapter.slug, nameEn: chapter.nameEn, nameUr: chapter.nameUr })),
      );
    }
    if (!concepts.length) throw new Error(`No concepts for ${key}`);
    bank.push(...questionsFromConcepts(grade, subject, concepts, quota));
  }

  if (bank.length < 300) throw new Error(`Expected at least 300 seeded questions, prepared ${bank.length}`);
  for (const item of bank) await upsertQuestion(db, item);

  const expected = new Map<string, Set<string>>();
  for (const item of bank) {
    const key = `${item.grade}:${item.subject}`;
    const stems = expected.get(key) ?? new Set<string>();
    stems.add(item.stemEn);
    expected.set(key, stems);
  }
  for (const [key, stems] of expected) {
    const [gradeSlug, subjectSlug] = key.split(":");
    const grade = (
      await db.select().from(grades).where(and(eq(grades.curriculumId, curriculum.id), eq(grades.slug, gradeSlug))).limit(1)
    )[0];
    const subject = grade
      ? (
          await db
            .select()
            .from(subjects)
            .where(and(eq(subjects.gradeId, grade.id), eq(subjects.slug, subjectSlug)))
            .limit(1)
        )[0]
      : undefined;
    if (!subject) continue;
    const chapterIds = (await db.select().from(chapters).where(eq(chapters.subjectId, subject.id))).map((chapter) => chapter.id);
    if (!chapterIds.length) continue;
    const rows = await db.select().from(questions).where(inArray(questions.chapterId, chapterIds));
    const staleIds = rows
      .filter((row) => {
        if (stems.has(row.stemEn)) return false;
        const tags = row.syllabusTags ?? [];
        const generated =
          /^(Which statement about |Define |Write a short note on |State the main idea of |Explain |Choose the correct statement for )/.test(row.stemEn) ||
          / is best described as:/.test(row.stemEn);
        return generated && (tags.includes(`ptb-${gradeSlug}-${subjectSlug}`) || tags.includes("ptb-alp-2026") || tags.includes("smart_syllabus_2027"));
      })
      .map((row) => row.id);
    if (staleIds.length) {
      await db.delete(questionAnswers).where(inArray(questionAnswers.questionId, staleIds));
      await db.delete(paperQuestions).where(inArray(paperQuestions.questionId, staleIds));
      await db.delete(mockExamQuestions).where(inArray(mockExamQuestions.questionId, staleIds));
      await db.delete(mockAnswers).where(inArray(mockAnswers.questionId, staleIds));
      await db.delete(questions).where(inArray(questions.id, staleIds));
    }
  }

  console.log(`Seeded PTB Class 9-12 bank: ${bank.length} questions`);
}

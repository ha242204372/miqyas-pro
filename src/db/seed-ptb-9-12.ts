import { readFileSync } from "node:fs";
import path from "node:path";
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
import { questionTypeCode, questionTypeId } from "../lib/catalog-refs";
import { isSeedOwnedQuestion } from "../lib/seed-ownership";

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

type BankItem = {
  ch: string;
  t: QType;
  en: string;
  ur: string;
  o?: string[];
  ou?: string[];
  c?: number;
  a: string;
  au: string;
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

const PLACEHOLDER_PATTERNS = [
  /is a core Class/i,
  /board answer should define/i,
  /Use set \d+ of this chapter/i,
  /classroom example for set/i,
  /is best described as/i,
  /not part of the Class \d+ syllabus/i,
  /Which statement about .+ is correct\?/i,
  /Choose the correct statement for /i,
  /in one or two sentences/i,
  /Write a short note on /i,
  /State the main idea of /i,
  /Include the definition, two key points/i,
  /long-question set \d+/i,
  /A complete answer defines the idea/i,
];

function isPlaceholderText(value: string | null | undefined) {
  if (!value) return false;
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
}

export { isSeedOwnedQuestion } from "../lib/seed-ownership";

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


function loadRealBank(): SeedQuestion[] {
  const files = [
    "ptb-real-bank-9.json",
    "ptb-real-bank-9b.json",
    "ptb-real-bank-9c.json",
    "ptb-real-bank-10a.json",
    "ptb-real-bank-10b.json",
    "ptb-real-bank-10c.json",
    "ptb-real-bank-10d.json",
    "ptb-real-bank-11a.json",
    "ptb-real-bank-11b.json",
    "ptb-real-bank-11c.json",
    "ptb-real-bank-11d.json",
    "ptb-real-bank-11e.json",
    "ptb-real-bank-12a.json",
    "ptb-real-bank-12b.json",
    "ptb-real-bank-12c.json",
    "ptb-real-bank-12d.json",
    "ptb-real-bank-12e.json",
  ];
  const out: SeedQuestion[] = [];
  for (const file of files) {
    const raw = JSON.parse(readFileSync(path.join(process.cwd(), "src/db", file), "utf8")) as Record<string, BankItem[]>;
    for (const [key, items] of Object.entries(raw)) {
      const [grade, subject] = key.split(":");
      for (const item of items) {
        if (item.t === "mcq") {
          if (!item.o || !item.ou || item.c === undefined || item.o.length !== 4 || item.ou.length !== 4) {
            throw new Error(`MCQ options missing for ${key}: ${item.en}`);
          }
        }
        out.push({
          grade,
          subject,
          chapterSlug: item.ch,
          questionType: item.t,
          marks: item.t === "mcq" ? 1 : item.t === "short" ? 2 : 5,
          difficulty: "medium",
          stemEn: item.en,
          stemUr: item.ur,
          optionsEn: item.o,
          optionsUr: item.ou,
          correctOptionIndex: item.c,
          answerKeyEn: item.a,
          answerKeyUr: item.au,
          explanationEn: item.a,
          explanationUr: item.au,
        });
      }
    }
  }
  return out;
}

function assertBankQuality(bank: SeedQuestion[]) {
  const stems = new Set<string>();
  const answers = new Map<string, string>();
  for (const item of bank) {
    const blob = [item.stemEn, item.stemUr, item.answerKeyEn, item.answerKeyUr, ...(item.optionsEn ?? []), ...(item.optionsUr ?? [])].join("\n");
    if (isPlaceholderText(blob)) throw new Error(`Placeholder text remains in seed bank: ${item.stemEn}`);
    const stemKey = `${item.grade}:${item.subject}:${item.stemEn}`;
    if (stems.has(stemKey)) throw new Error(`Duplicate stem in ${item.grade} ${item.subject}: ${item.stemEn}`);
    stems.add(stemKey);
    if (item.questionType !== "mcq") {
      const answerKey = `${item.grade}:${item.subject}:${item.answerKeyEn}`;
      const previous = answers.get(answerKey);
      if (previous) throw new Error(`Repeated answer in ${item.grade} ${item.subject}: ${item.stemEn} / ${previous}`);
      answers.set(answerKey, item.stemEn);
    }
    if (!item.stemUr.trim() || !item.answerKeyUr.trim()) throw new Error(`Missing Urdu for ${item.stemEn}`);
  }
  for (const [key, quota] of Object.entries(QUOTAS)) {
    const [grade, subject] = key.split(":");
    const rows = bank.filter((item) => item.grade === grade && item.subject === subject);
    for (const type of ["mcq", "short", "long"] as const) {
      const count = rows.filter((item) => item.questionType === type).length;
      if (count < quota[type]) throw new Error(`${key} has ${count} ${type} questions, needs ${quota[type]}`);
    }
  }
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
  const chapter = chapterRows.find((row) => row.slug === chapterSlug);
  if (!chapter) throw new Error(`Chapter ${chapterSlug} not found for ${gradeSlug} ${subjectSlug}`);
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
    questionTypeId: await questionTypeId(item.questionType),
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
  return row.id;
}

async function rewriteQuestion(db: Db, questionId: string, item: SeedQuestion) {
  const node = await resolveChapter(db, item.grade, item.subject, item.chapterSlug);
  await db
    .update(questions)
    .set({
      chapterId: node.chapter.id,
      curriculumId: node.curriculum.id,
      questionTypeId: await questionTypeId(item.questionType),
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
      syllabusTags: ["smart_syllabus_2027", `ptb-${item.grade}-${item.subject}`],
      smartSyllabusStatus: "included",
      smartSyllabus2027: true,
    })
    .where(eq(questions.id, questionId));
  const answerValues = {
    questionId,
    correctOptionIndex: item.correctOptionIndex ?? null,
    correctOptionLetter: item.correctOptionIndex === undefined ? null : LETTERS[item.correctOptionIndex],
    answerKeyEn: item.answerKeyEn,
    answerKeyUr: item.answerKeyUr,
    explanationEn: item.explanationEn,
    explanationUr: item.explanationUr,
    updatedAt: new Date(),
  };
  const existingAnswer = (
    await db.select().from(questionAnswers).where(eq(questionAnswers.questionId, questionId)).limit(1)
  )[0];
  if (!existingAnswer) await db.insert(questionAnswers).values(answerValues);
  else await db.update(questionAnswers).set(answerValues).where(eq(questionAnswers.id, existingAnswer.id));
}

async function cleanPlaceholderQuestions(db: Db, bank: SeedQuestion[]) {
  const answerRows = await db.select().from(questionAnswers);
  const questionRows = await db.select().from(questions);
  const answerByQuestion = new Map(answerRows.map((row) => [row.questionId, row]));
  const placeholderIds = questionRows
    .filter((row) => {
      if (!isSeedOwnedQuestion(row)) return false;
      const answer = answerByQuestion.get(row.id);
      const optionText = [...(row.optionsEn ?? []), ...(row.optionsUr ?? [])].join("\n");
      return (
        isPlaceholderText(row.stemEn) ||
        isPlaceholderText(row.stemUr) ||
        isPlaceholderText(row.answerKeyEn) ||
        isPlaceholderText(row.answerKeyUr) ||
        isPlaceholderText(row.explanationEn) ||
        isPlaceholderText(optionText) ||
        isPlaceholderText(answer?.answerKeyEn) ||
        isPlaceholderText(answer?.answerKeyUr) ||
        isPlaceholderText(answer?.explanationEn) ||
        isPlaceholderText(answer?.explanationUr)
      );
    })
    .map((row) => row.id);

  if (!placeholderIds.length) return;

  const paperRefs = await db.select().from(paperQuestions).where(inArray(paperQuestions.questionId, placeholderIds));
  const mockRefs = await db.select().from(mockExamQuestions).where(inArray(mockExamQuestions.questionId, placeholderIds));
  const referenced = new Set([...paperRefs.map((row) => row.questionId), ...mockRefs.map((row) => row.questionId)]);

  const occupied = new Set(questionRows.map((row) => `${row.chapterId}::${row.stemEn}`));
  const usedReplacement = new Set<string>();
  const nextReplacement = async (questionType: string) => {
    for (const item of bank) {
      if (item.questionType !== questionType || usedReplacement.has(item.stemEn)) continue;
      const node = await resolveChapter(db, item.grade, item.subject, item.chapterSlug);
      const key = `${node.chapter.id}::${item.stemEn}`;
      if (occupied.has(key)) continue;
      usedReplacement.add(item.stemEn);
      occupied.add(key);
      return item;
    }
    throw new Error(`No replacement question available for referenced placeholder of type ${questionType}`);
  };

  for (const id of placeholderIds) {
    if (!referenced.has(id)) continue;
    const row = questionRows.find((item) => item.id === id);
    if (!row) continue;
    await rewriteQuestion(db, id, await nextReplacement(await questionTypeCode(row.questionTypeId)));
  }

  const deleteIds = placeholderIds.filter((id) => !referenced.has(id));
  if (deleteIds.length) {
    await db.delete(mockAnswers).where(inArray(mockAnswers.questionId, deleteIds));
    await db.delete(questionAnswers).where(inArray(questionAnswers.questionId, deleteIds));
    await db.delete(questions).where(inArray(questions.id, deleteIds));
  }
}

async function assertNoPlaceholders(db: Db) {
  const rows = await db
    .select({
      stemEn: questions.stemEn,
      answerKeyEn: questionAnswers.answerKeyEn,
      explanationEn: questionAnswers.explanationEn,
    })
    .from(questionAnswers)
    .innerJoin(questions, eq(questions.id, questionAnswers.questionId));
  const owned = await db
    .select({
      id: questions.id,
      boardTag: questions.boardTag,
      isCustom: questions.isCustom,
      syllabusTags: questions.syllabusTags,
      stemEn: questions.stemEn,
    })
    .from(questions);
  const ownedIds = new Set(owned.filter((row) => isSeedOwnedQuestion(row)).map((row) => row.stemEn));
  const bad = rows.filter(
    (row) =>
      ownedIds.has(row.stemEn) &&
      (isPlaceholderText(row.stemEn) || isPlaceholderText(row.answerKeyEn) || isPlaceholderText(row.explanationEn)),
  );
  if (bad.length) {
    throw new Error(`Placeholder questions remain after seed: ${bad.length}. Example: ${bad[0]?.stemEn}`);
  }
}

export async function seedPtbNineToTwelve(db: Db) {
  const bank = [...BIO9_SHORT_LONG, ...loadRealBank()];
  assertBankQuality(bank);
  await cleanPlaceholderQuestions(db, bank);
  for (const item of bank) await upsertQuestion(db, item);
  await cleanPlaceholderQuestions(db, bank);
  await assertNoPlaceholders(db);
  console.log(`Seeded PTB Class 9-12 bank: ${bank.length} genuine questions`);
}


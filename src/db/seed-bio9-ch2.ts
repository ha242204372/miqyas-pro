import { and, eq } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import {
  chapters,
  curricula,
  grades,
  mockExamQuestions,
  mockExams,
  questionAnswers,
  questions,
  subjects,
} from "./schema";
import { questionTypeId } from "../lib/catalog-refs";

type Db = ReturnType<typeof drizzle>;

type BioMcq = {
  stemEn: string;
  stemUr: string;
  optionsEn: [string, string, string, string];
  optionsUr: [string, string, string, string];
  correct: 0 | 1 | 2 | 3;
  explanationEn: string;
  explanationUr: string;
};

const LETTERS = ["A", "B", "C", "D"] as const;

export const BIO9_CH2_MCQS: BioMcq[] = [
  {
    stemEn: "Viruses are described as acellular because they:",
    stemUr: "وائرسز کو غیر خلوی اس لیے کہا جاتا ہے کیونکہ وہ:",
    optionsEn: ["Are made of many specialized cells", "Are not composed of cells", "Contain a true nucleus", "Have a cellulose cell wall"],
    optionsUr: ["کئی مخصوص خلیوں سے بنے ہوتے ہیں", "خلیوں سے نہیں بنے ہوتے", "حقیقی مرکزہ رکھتے ہیں", "سیلولوز کی خلوی دیوار رکھتے ہیں"],
    correct: 1,
    explanationEn: "A virus is not a cell. It has no cytoplasm, nucleus, or organelles.",
    explanationUr: "وائرس خلیہ نہیں ہوتا۔ اس میں سائٹوپلازم، مرکزہ یا عضویات نہیں ہوتیں۔",
  },
  {
    stemEn: "Which of these is a true fish according to the biologist's definition?",
    stemUr: "ماہر حیاتیات کی تعریف کے مطابق ان میں سے حقیقی مچھلی کون سی ہے؟",
    optionsEn: ["Crayfish", "Jellyfish", "Starfish", "Rohu (Labeo rohita)"],
    optionsUr: ["کرے فش", "جیلی فش", "اسٹار فش", "رہو (لیبیو روہتا)"],
    correct: 3,
    explanationEn: "True fish have a backbone, fins, and gills. Crayfish, jellyfish, and starfish only share the word fish.",
    explanationUr: "حقیقی مچھلی میں ریڑھ کی ہڈی، پر اور گلپھڑے ہوتے ہیں۔ کرے فش، جیلی فش اور اسٹار فش صرف نام میں مچھلی ہیں۔",
  },
  {
    stemEn: "A typical virus particle consists of:",
    stemUr: "ایک عام وائرس ذرہ مشتمل ہوتا ہے:",
    optionsEn: ["Cellulose wall and chloroplasts", "Nucleic acid enclosed in a protein coat (capsid)", "Only a lipid membrane with ribosomes", "A nucleus and mitochondria"],
    optionsUr: ["سیلولوز دیوار اور کلوروپلاسٹ", "پروٹین غلاف (کیپسڈ) میں بند نیوکلک ایسڈ", "صرف رائبوسوم والی لپڈ جھلی", "مرکزہ اور مائٹوکونڈریا"],
    correct: 1,
    explanationEn: "The viral genome is DNA or RNA, wrapped in a protein capsid. Some viruses also have an envelope.",
    explanationUr: "وائرس کا جینوم ڈی این اے یا آر این اے ہوتا ہے جو پروٹین کیپسڈ میں لپٹا ہوتا ہے۔ بعض وائرسز پر غلاف بھی ہوتا ہے۔",
  },
  {
    stemEn: "Silverfish is not a true fish mainly because it:",
    stemUr: "سلور فش حقیقی مچھلی نہیں کیونکہ اس میں:",
    optionsEn: ["Lives only in freshwater", "Lacks fins, gills, and a backbone", "Has a bony skeleton and scales", "Breathes only through gills"],
    optionsUr: ["صرف تازہ پانی میں رہتی ہے", "پر، گلپھڑے اور ریڑھ کی ہڈی نہیں ہوتے", "ہڈیوں کا ڈھانچہ اور چھلکے ہوتے ہیں", "صرف گلپھڑوں سے سانس لیتی ہے"],
    correct: 1,
    explanationEn: "Silverfish is a wingless insect. It has no fins, gills, or vertebral column.",
    explanationUr: "سلور فش ایک بے پر کیڑا ہے۔ اس میں پر، گلپھڑے یا ریڑھ کی ہڈی نہیں ہوتی۔",
  },
  {
    stemEn: "Binomial nomenclature is the system of:",
    stemUr: "ثنائی تسمیہ وہ نظام ہے جس میں:",
    optionsEn: ["Giving every organism a two-part scientific name", "Naming organisms only by local common names", "Classifying organisms by colour alone", "Using three names for every plant"],
    optionsUr: ["ہر جاندار کو دو حصوں والا سائنسی نام دینا", "جانداروں کو صرف مقامی عام نام دینا", "صرف رنگ کی بنیاد پر درجہ بندی", "ہر پودے کے تین نام رکھنا"],
    correct: 0,
    explanationEn: "Each scientific name has two parts: the genus and the species.",
    explanationUr: "ہر سائنسی نام کے دو حصے ہوتے ہیں: جنس اور نوع۔",
  },
  {
    stemEn: "Viruses are best described as:",
    stemUr: "وائرسز کی بہترین تعریف یہ ہے کہ وہ:",
    optionsEn: ["Free-living cells with independent metabolism", "Acellular obligate parasites with no independent metabolism", "Photosynthetic prokaryotes", "Multicellular fungi"],
    optionsUr: ["آزاد خلیے جو خود میٹابولزم کرتے ہیں", "غیر خلوی لازمی طفیلی جن کا آزاد میٹابولزم نہیں ہوتا", "ضیائی تالیف کرنے والے پروکیریوٹس", "کثیر خلوی فنجائی"],
    correct: 1,
    explanationEn: "Viruses can reproduce only inside a living host cell and cannot carry out metabolism on their own.",
    explanationUr: "وائرس صرف زندہ میزبان خلیے کے اندر افزائش کرتے ہیں اور خود میٹابولزم نہیں کر سکتے۔",
  },
  {
    stemEn: "In a scientific name, the second part denotes the:",
    stemUr: "سائنسی نام کا دوسرا حصہ ظاہر کرتا ہے:",
    optionsEn: ["Kingdom", "Genus", "Species", "Family"],
    optionsUr: ["مملکت", "جنس", "نوع", "خاندان"],
    correct: 2,
    explanationEn: "The first part is the genus; the second part is the species.",
    explanationUr: "پہلا حصہ جنس ہوتا ہے اور دوسرا حصہ نوع۔",
  },
  {
    stemEn: "The regional Urdu name “Ganda” is commonly used for:",
    stemUr: "علاقائی اردو نام ”گنڈا“ عام طور پر کس کے لیے استعمال ہوتا ہے؟",
    optionsEn: ["Potato", "Onion", "Tomato", "Wheat"],
    optionsUr: ["آلو", "پیاز", "ٹماٹر", "گندم"],
    correct: 1,
    explanationEn: "In several regions of Pakistan, onion is called Ganda, while its scientific name is Allium cepa.",
    explanationUr: "پاکستان کے کئی علاقوں میں پیاز کو گنڈا کہا جاتا ہے، جبکہ اس کا سائنسی نام ایلیم سیپا ہے۔",
  },
  {
    stemEn: "Scientific names are accepted worldwide mainly because they:",
    stemUr: "سائنسی نام دنیا بھر میں اس لیے قبول کیے جاتے ہیں کیونکہ وہ:",
    optionsEn: ["Change with every local language", "Are based on scientific rules and remain the same everywhere", "Are always written in Urdu", "Describe only the colour of the organism"],
    optionsUr: ["ہر مقامی زبان کے ساتھ بدل جاتے ہیں", "سائنسی قواعد پر مبنی ہیں اور ہر جگہ ایک جیسے رہتے ہیں", "ہمیشہ اردو میں لکھے جاتے ہیں", "صرف جاندار کا رنگ بتاتے ہیں"],
    correct: 1,
    explanationEn: "A scientific name follows agreed rules, so scientists in every country can identify the same organism.",
    explanationUr: "سائنسی نام طے شدہ قواعد پر ہوتا ہے، اس لیے ہر ملک کے سائنس دان ایک ہی جاندار کو پہچان سکتے ہیں۔",
  },
  {
    stemEn: "An advantage of binomial nomenclature is that it:",
    stemUr: "ثنائی تسمیہ کا فائدہ یہ ہے کہ یہ:",
    optionsEn: ["Gives one stable name used by scientists everywhere", "Shows the genus and species of the organism", "Avoids confusion caused by many common names", "All of the above"],
    optionsUr: ["سائنس دانوں کے لیے ہر جگہ ایک مستحکم نام دیتا ہے", "جاندار کی جنس اور نوع ظاہر کرتا ہے", "کئی عام ناموں سے پیدا ہونے والی الجھن دور کرتا ہے", "مذکورہ بالا سب"],
    correct: 3,
    explanationEn: "Binomial names are universal, show genus and species, and remove ambiguity of common names.",
    explanationUr: "ثنائی نام عالمی ہوتے ہیں، جنس اور نوع بتاتے ہیں، اور عام ناموں کی الجھن ختم کرتے ہیں۔",
  },
  {
    stemEn: "Viroids are infectious agents composed of:",
    stemUr: "ورائڈز متعدی عوامل ہیں جو بنے ہوتے ہیں:",
    optionsEn: ["Infectious proteins only", "Infectious RNA without a protein coat", "A complete bacterial cell", "DNA enclosed in a cellulose wall"],
    optionsUr: ["صرف متعدی پروٹین", "پروٹین غلاف کے بغیر متعدی آر این اے", "مکمل بیکٹیریل خلیہ", "سیلولوز دیوار میں بند ڈی این اے"],
    correct: 1,
    explanationEn: "A viroid is a short circular RNA molecule that infects plants. It has no capsid.",
    explanationUr: "ورائڈ ایک مختصر دائروی آر این اے ہے جو پودوں کو متاثر کرتا ہے۔ اس پر کیپسڈ نہیں ہوتا۔",
  },
  {
    stemEn: "In a correctly written scientific name, the species name begins with a:",
    stemUr: "درست لکھے گئے سائنسی نام میں نوع کا نام شروع ہوتا ہے:",
    optionsEn: ["Capital letter", "Lowercase letter", "Number", "Urdu letter only"],
    optionsUr: ["بڑے حرف سے", "چھوٹے حرف سے", "ہندسے سے", "صرف اردو حرف سے"],
    correct: 1,
    explanationEn: "The genus starts with a capital letter; the species starts with a lowercase letter, as in Homo sapiens.",
    explanationUr: "جنس بڑے حرف سے شروع ہوتی ہے اور نوع چھوٹے حرف سے، جیسے Homo sapiens۔",
  },
  {
    stemEn: "Viruses, prions, and viroids share which common trait?",
    stemUr: "وائرسز، پری آنز اور ورائڈز میں کون سی مشترک خصوصیت ہے؟",
    optionsEn: ["They are all cellular organisms", "They are all infectious", "They all perform photosynthesis", "They all have ribosomes"],
    optionsUr: ["یہ سب خلوی جاندار ہیں", "یہ سب متعدی ہیں", "یہ سب ضیائی تالیف کرتے ہیں", "یہ سب رائبوسوم رکھتے ہیں"],
    correct: 1,
    explanationEn: "All three can cause infection, even though none of them is a cell.",
    explanationUr: "تینوں انفیکشن پیدا کر سکتے ہیں، حالانکہ ان میں سے کوئی خلیہ نہیں۔",
  },
  {
    stemEn: "Scientific names of organisms are usually derived from:",
    stemUr: "جانداروں کے سائنسی نام عموماً ماخوذ ہوتے ہیں:",
    optionsEn: ["Latin", "Only modern English", "Chinese exclusively", "Local Punjabi spellings"],
    optionsUr: ["لاطینی", "صرف جدید انگریزی", "صرف چینی", "مقامی پنجابی ہجے"],
    correct: 0,
    explanationEn: "Binomial names are Latin or Latinized so they stay stable across languages.",
    explanationUr: "ثنائی نام لاطینی یا لاطینی طرز کے ہوتے ہیں تاکہ زبان بدلنے پر بھی مستحکم رہیں۔",
  },
  {
    stemEn: "Prions are infectious agents made of:",
    stemUr: "پری آنز متعدی عوامل ہیں جو بنے ہوتے ہیں:",
    optionsEn: ["Infectious proteins", "Naked infectious RNA", "A DNA genome with a capsid", "Living fungal hyphae"],
    optionsUr: ["متعدی پروٹین", "ننگا متعدی آر این اے", "کیپسڈ والا ڈی این اے جینوم", "زندہ فنجائی ہائفے"],
    correct: 0,
    explanationEn: "A prion is a misfolded protein that can cause other proteins to misfold. It has no nucleic acid.",
    explanationUr: "پری آن ایک غلط تہہ شدہ پروٹین ہے جو دوسرے پروٹینز کو بھی بگاڑ سکتا ہے۔ اس میں نیوکلک ایسڈ نہیں ہوتا۔",
  },
  {
    stemEn: "Among common microbes, which one is acellular?",
    stemUr: "عام جراثیم میں سے کون سا غیر خلوی ہے؟",
    optionsEn: ["Bacterium", "Yeast", "Amoeba", "Virus"],
    optionsUr: ["بیکٹیریم", "خمیر", "امیبہ", "وائرس"],
    correct: 3,
    explanationEn: "Bacteria, yeast, and amoeba are cells. A virus is acellular.",
    explanationUr: "بیکٹیریا، خمیر اور امیبہ خلیے ہیں۔ وائرس غیر خلوی ہے۔",
  },
  {
    stemEn: "Which structures are absent in viruses?",
    stemUr: "وائرسز میں کون سی ساختیں موجود نہیں ہوتیں؟",
    optionsEn: ["A protein coat", "Nucleic acid", "Cellular organelles such as ribosomes and mitochondria", "An envelope in some viruses"],
    optionsUr: ["پروٹین غلاف", "نیوکلک ایسڈ", "خلوی عضویات جیسے رائبوسوم اور مائٹوکونڈریا", "بعض وائرسز میں غلاف"],
    correct: 2,
    explanationEn: "Viruses lack cytoplasm and organelles. They use the host cell's machinery.",
    explanationUr: "وائرسز میں سائٹوپلازم اور عضویات نہیں ہوتیں۔ وہ میزبان خلیے کی مشینری استعمال کرتے ہیں۔",
  },
  {
    stemEn: "The scientific name Solanum tuberosum refers to:",
    stemUr: "سائنسی نام Solanum tuberosum کس کا ہے؟",
    optionsEn: ["Tomato", "Potato", "Onion", "Honey bee"],
    optionsUr: ["ٹماٹر", "آلو", "پیاز", "شہد کی مکھی"],
    correct: 1,
    explanationEn: "Solanum tuberosum is the potato. Tomato is a related Solanum species.",
    explanationUr: "Solanum tuberosum آلو ہے۔ ٹماٹر اسی جنس Solanum کی ایک اور نوع ہے۔",
  },
  {
    stemEn: "Latin is used for scientific names mainly because it:",
    stemUr: "سائنسی ناموں کے لیے لاطینی اس لیے استعمال ہوتی ہے کیونکہ یہ:",
    optionsEn: ["Is spoken as the national language of every country", "Is not spoken as a living national language, so meanings stay stable", "Changes spelling every year", "Is easier than every other language for children"],
    optionsUr: ["ہر ملک کی قومی زبان کے طور پر بولی جاتی ہے", "کسی زندہ قومی زبان کے طور پر نہیں بولی جاتی، اس لیے معانی مستحکم رہتے ہیں", "ہر سال ہجے بدل دیتی ہے", "بچوں کے لیے ہر زبان سے آسان ہے"],
    correct: 1,
    explanationEn: "Because Latin is not a living national language, scientific names do not drift with everyday speech.",
    explanationUr: "چونکہ لاطینی کوئی زندہ قومی زبان نہیں، سائنسی نام روزمرہ بول چال کے ساتھ نہیں بدلتے۔",
  },
  {
    stemEn: "When a scientific name is printed, it is usually:",
    stemUr: "جب سائنسی نام چھاپا جاتا ہے تو عموماً اسے:",
    optionsEn: ["Written in bold capitals only", "Italicized", "Placed inside quotation marks", "Translated into the local language"],
    optionsUr: ["صرف موٹے بڑے حروف میں لکھا جاتا ہے", "ترچھا (اٹالکس) لکھا جاتا ہے", "واوین میں رکھا جاتا ہے", "مقامی زبان میں ترجمہ کیا جاتا ہے"],
    correct: 1,
    explanationEn: "Printed scientific names are italicized, for example Homo sapiens.",
    explanationUr: "چھپے ہوئے سائنسی نام ترچھے لکھے جاتے ہیں، مثلاً Homo sapiens۔",
  },
  {
    stemEn: "Viruses are placed at the borderline of living and non-living because they:",
    stemUr: "وائرسز کو جاندار اور غیر جاندار کی سرحد پر اس لیے رکھا جاتا ہے کیونکہ وہ:",
    optionsEn: ["Grow on their own in distilled water", "Show living features only inside a host cell", "Have a complete cellular metabolism", "Are always visible with the naked eye"],
    optionsUr: ["مقطر پانی میں خود بخود بڑھتے ہیں", "صرف میزبان خلیے کے اندر جاندار خصوصیات دکھاتے ہیں", "مکمل خلوی میٹابولزم رکھتے ہیں", "ہمیشہ ننگی آنکھ سے نظر آتے ہیں"],
    correct: 1,
    explanationEn: "Outside a host, a virus is inert. Inside a host cell it can replicate.",
    explanationUr: "میزبان کے باہر وائرس غیر فعال ہوتا ہے۔ میزبان خلیے کے اندر یہ نقل بنا سکتا ہے۔",
  },
  {
    stemEn: "In a host organism, viruses act as:",
    stemUr: "میزبان جاندار میں وائرس کام کرتے ہیں:",
    optionsEn: ["Obligate parasites", "Free-living autotrophs", "Decomposers in soil only", "Independent photosynthetic cells"],
    optionsUr: ["لازمی طفیلی", "آزاد خود پرورد", "صرف مٹی میں تحلیل کار", "آزاد ضیائی تالیفی خلیے"],
    correct: 0,
    explanationEn: "A virus must enter a living host cell to reproduce, so it is an obligate parasite.",
    explanationUr: "وائرس کو افزائش کے لیے زندہ میزبان خلیے میں داخل ہونا پڑتا ہے، اس لیے یہ لازمی طفیلی ہے۔",
  },
  {
    stemEn: "Viruses use the host cell mainly for:",
    stemUr: "وائرس میزبان خلیے کو بنیادی طور پر استعمال کرتے ہیں:",
    optionsEn: ["Protein synthesis and replication", "Making cellulose walls for the host", "Digesting soil minerals", "Producing chlorophyll"],
    optionsUr: ["پروٹین سازی اور نقل", "میزبان کے لیے سیلولوز دیواریں بنانے", "مٹی کے معدنیات ہضم کرنے", "کلوروفل پیدا کرنے"],
    correct: 0,
    explanationEn: "Viral genes direct the host cell to make viral proteins and copies of the viral genome.",
    explanationUr: "وائرس کے جینز میزبان خلیے سے وائرل پروٹین اور وائرل جینوم کی نقول بنواتے ہیں۔",
  },
  {
    stemEn: "The scientific name of onion is:",
    stemUr: "پیاز کا سائنسی نام ہے:",
    optionsEn: ["Solanum tuberosum", "Allium cepa", "Panthera tigris", "Homo sapiens"],
    optionsUr: ["Solanum tuberosum", "Allium cepa", "Panthera tigris", "Homo sapiens"],
    correct: 1,
    explanationEn: "Onion is Allium cepa. The regional name Ganda refers to the same plant.",
    explanationUr: "پیاز Allium cepa ہے۔ علاقائی نام گنڈا اسی پودے کے لیے ہے۔",
  },
  {
    stemEn: "Binomial nomenclature was introduced by:",
    stemUr: "ثنائی تسمیہ متعارف کروایا:",
    optionsEn: ["Carolus Linnaeus", "Louis Pasteur", "Alexander Fleming", "Charles Darwin"],
    optionsUr: ["کارولس لینئیس", "لوئی پاسچر", "الیگزینڈر فلیمنگ", "چارلس ڈارون"],
    correct: 0,
    explanationEn: "Linnaeus established the two-part naming system used for species.",
    explanationUr: "لینئیس نے انواع کے لیے دو حصوں والا نام رکھنے کا نظام قائم کیا۔",
  },
  {
    stemEn: "In a scientific name, the first letter of the genus is:",
    stemUr: "سائنسی نام میں جنس کا پہلا حرف ہوتا ہے:",
    optionsEn: ["Always lowercase", "Capitalized", "Replaced by a number", "Omitted in print"],
    optionsUr: ["ہمیشہ چھوٹا", "بڑا حرف", "ہندسے سے بدلا ہوا", "چھپائی میں حذف"],
    correct: 1,
    explanationEn: "Genus begins with a capital letter, as in Panthera tigris.",
    explanationUr: "جنس بڑے حرف سے شروع ہوتی ہے، جیسے Panthera tigris۔",
  },
  {
    stemEn: "The first part of a scientific name is the:",
    stemUr: "سائنسی نام کا پہلا حصہ ہوتا ہے:",
    optionsEn: ["Species", "Genus", "Family", "Common name"],
    optionsUr: ["نوع", "جنس", "خاندان", "عام نام"],
    correct: 1,
    explanationEn: "Binomial names are written as Genus species.",
    explanationUr: "ثنائی نام Genus species کی ترتیب میں لکھے جاتے ہیں۔",
  },
  {
    stemEn: "Prions and viroids are kept outside the five-kingdom classification mainly because they:",
    stemUr: "پری آنز اور ورائڈز کو پانچ مملکتوں کی درجہ بندی سے باہر اس لیے رکھا جاتا ہے کیونکہ ان میں:",
    optionsEn: ["Are too large to study", "Lack cellular structure", "Live only in oceans", "Have a true nucleus"],
    optionsUr: ["مطالعے کے لیے بہت بڑے ہیں", "خلوی ساخت نہیں ہوتی", "صرف سمندروں میں رہتے ہیں", "حقیقی مرکزہ ہوتا ہے"],
    correct: 1,
    explanationEn: "Kingdom classification is based on cellular organisms. Prions and viroids are acellular.",
    explanationUr: "مملکتوں کی درجہ بندی خلوی جانداروں پر مبنی ہے۔ پری آنز اور ورائڈز غیر خلوی ہیں۔",
  },
  {
    stemEn: "Apis cerana is the scientific name of the:",
    stemUr: "Apis cerana سائنسی نام ہے:",
    optionsEn: ["Housefly", "Honey bee", "Mosquito", "Silkworm"],
    optionsUr: ["گھریلو مکھی", "شہد کی مکھی", "مچھر", "ریشم کا کیڑا"],
    correct: 1,
    explanationEn: "Apis cerana is the Asian honey bee.",
    explanationUr: "Apis cerana ایشیائی شہد کی مکھی ہے۔",
  },
  {
    stemEn: "The scientific name of the human is:",
    stemUr: "انسان کا سائنسی نام ہے:",
    optionsEn: ["Panthera tigris", "Homo sapiens", "Allium cepa", "Apis cerana"],
    optionsUr: ["Panthera tigris", "Homo sapiens", "Allium cepa", "Apis cerana"],
    correct: 1,
    explanationEn: "Humans are classified as Homo sapiens.",
    explanationUr: "انسانوں کو Homo sapiens کہا جاتا ہے۔",
  },
  {
    stemEn: "Prions and viroids are similar because both are:",
    stemUr: "پری آنز اور ورائڈز اس لیے مشابہ ہیں کیونکہ دونوں:",
    optionsEn: ["Acellular", "Multicellular animals", "Green plants", "True bacteria"],
    optionsUr: ["غیر خلوی ہیں", "کثیر خلوی جانور ہیں", "سبز پودے ہیں", "حقیقی بیکٹیریا ہیں"],
    correct: 0,
    explanationEn: "Neither prions nor viroids have a cellular structure.",
    explanationUr: "نہ پری آن اور نہ ورائڈ خلوی ساخت رکھتے ہیں۔",
  },
  {
    stemEn: "The common name “blackbird” is ambiguous because it may refer to:",
    stemUr: "عام نام ”بلیک برڈ“ مبہم ہے کیونکہ اس سے مراد ہو سکتی ہے:",
    optionsEn: ["Only the sparrow", "Crow and raven", "Only the parrot", "Only the eagle"],
    optionsUr: ["صرف چڑیا", "کوا اور ریون", "صرف طوطا", "صرف عقاب"],
    correct: 1,
    explanationEn: "Common names vary by region. Crow and raven may both be called blackbirds, so scientific names are clearer.",
    explanationUr: "عام نام علاقے کے ساتھ بدلتے ہیں۔ کوے اور ریون دونوں کو بلیک برڈ کہا جا سکتا ہے، اس لیے سائنسی نام زیادہ واضح ہیں۔",
  },
  {
    stemEn: "Viruses are not placed in any kingdom because they:",
    stemUr: "وائرسز کو کسی مملکت میں نہیں رکھا جاتا کیونکہ وہ:",
    optionsEn: ["Are acellular and lack independent life processes", "Are larger than animals", "Always live only in plants", "Have a true nucleus and mitochondria"],
    optionsUr: ["غیر خلوی ہیں اور آزاد حیاتی عمل نہیں رکھتے", "جانوروں سے بڑے ہیں", "ہمیشہ صرف پودوں میں رہتے ہیں", "حقیقی مرکزہ اور مائٹوکونڈریا رکھتے ہیں"],
    correct: 0,
    explanationEn: "Kingdoms group cellular organisms. Viruses do not meet that basic requirement.",
    explanationUr: "مملکتیں خلوی جانداروں کو گروہ کرتی ہیں۔ وائرس اس بنیادی شرط پر پورا نہیں اترتے۔",
  },
  {
    stemEn: "The two parts of a binomial name are:",
    stemUr: "ثنائی نام کے دو حصے ہیں:",
    optionsEn: ["Kingdom and phylum", "Genus and species", "Family and order", "Common name and local name"],
    optionsUr: ["مملکت اور فائلم", "جنس اور نوع", "خاندان اور رتبہ", "عام نام اور مقامی نام"],
    correct: 1,
    explanationEn: "A binomial name consists of the genus followed by the species.",
    explanationUr: "ثنائی نام میں پہلے جنس اور پھر نوع آتی ہے۔",
  },
  {
    stemEn: "Infectious naked RNA particles that cause many plant diseases are:",
    stemUr: "متعدی ننگے آر این اے ذرات جو پودوں کی کئی بیماریاں پیدا کرتے ہیں، کہلاتے ہیں:",
    optionsEn: ["Prions", "Viroids", "Lichens", "Yeast cells"],
    optionsUr: ["پری آنز", "ورائڈز", "لائیکنز", "خمیر کے خلیے"],
    correct: 1,
    explanationEn: "Viroids are naked RNA molecules and are well known as plant pathogens.",
    explanationUr: "ورائڈز ننگے آر این اے مالیکیول ہیں اور پودوں کے معروف بیماری کار ہیں۔",
  },
  {
    stemEn: "The word “binomial” in binomial nomenclature means:",
    stemUr: "ثنائی تسمیہ میں لفظ ”binomial“ کا مطلب ہے:",
    optionsEn: ["Three-part name", "Two-part name", "Name without a genus", "Only a common name"],
    optionsUr: ["تین حصوں والا نام", "دو حصوں والا نام", "جنس کے بغیر نام", "صرف عام نام"],
    correct: 1,
    explanationEn: "Bi- means two, so a binomial name has two parts.",
    explanationUr: "بائی کا مطلب دو ہے، اس لیے ثنائی نام کے دو حصے ہوتے ہیں۔",
  },
  {
    stemEn: "The scientific name of the tiger is:",
    stemUr: "شیر کا سائنسی نام ہے:",
    optionsEn: ["Panthera tigris", "Homo sapiens", "Apis cerana", "Allium cepa"],
    optionsUr: ["Panthera tigris", "Homo sapiens", "Apis cerana", "Allium cepa"],
    correct: 0,
    explanationEn: "The tiger is Panthera tigris.",
    explanationUr: "شیر Panthera tigris ہے۔",
  },
  {
    stemEn: "Prions cause:",
    stemUr: "پری آنز پیدا کرتے ہیں:",
    optionsEn: ["Only seasonal influenza", "Neurodegenerative brain diseases such as mad cow disease (BSE)", "Vitamin deficiency only", "Cancer as their only known disease"],
    optionsUr: ["صرف موسمی انفلوئنزا", "دماغ کی تنزلی بیماریاں جیسے پاگل گائے کی بیماری (بی ایس ای)", "صرف وٹامن کی کمی", "کینسر بطور ان کی واحد معلوم بیماری"],
    correct: 1,
    explanationEn: "Prions damage nervous tissue. Mad cow disease (BSE) is a prion disease. Prions are not the cause of cancer.",
    explanationUr: "پری آنز عصبی بافت کو نقصان پہنچاتے ہیں۔ پاگل گائے کی بیماری (بی ایس ای) پری آن بیماری ہے۔ پری آن کینسر کا سبب نہیں۔",
  },
  {
    stemEn: "Viruses can infect:",
    stemUr: "وائرس متاثر کر سکتے ہیں:",
    optionsEn: ["Only animals", "Only plants", "Plants, animals, and bacteria", "Only non-living crystals"],
    optionsUr: ["صرف جانور", "صرف پودے", "پودے، جانور اور بیکٹیریا", "صرف غیر جاندار قلمیں"],
    correct: 2,
    explanationEn: "Viruses have a host range that includes plants, animals, and bacteria. Viruses that infect bacteria are bacteriophages.",
    explanationUr: "وائرسز پودوں، جانوروں اور بیکٹیریا کو متاثر کر سکتے ہیں۔ بیکٹیریا کو متاثر کرنے والے وائرس بیکٹیریوفیج کہلاتے ہیں۔",
  },
  {
    stemEn: "In the Class 9 textbook naming used here, the scientific name of tomato is:",
    stemUr: "یہاں جماعت نہم کی کتاب کے نام کے مطابق ٹماٹر کا سائنسی نام ہے:",
    optionsEn: ["Solanum tuberosum", "Solanum esculentum", "Allium cepa", "Apis cerana"],
    optionsUr: ["Solanum tuberosum", "Solanum esculentum", "Allium cepa", "Apis cerana"],
    correct: 1,
    explanationEn: "The textbook name is Solanum esculentum. The currently accepted botanical name is Solanum lycopersicum.",
    explanationUr: "کتابی نام Solanum esculentum ہے۔ موجودہ تسلیم شدہ نباتاتی نام Solanum lycopersicum ہے۔",
  },
  {
    stemEn: "When a scientific name is handwritten, the genus and species are:",
    stemUr: "جب سائنسی نام ہاتھ سے لکھا جاتا ہے تو جنس اور نوع کو:",
    optionsEn: ["Joined by a hyphen only", "Underlined separately", "Written entirely in capitals", "Replaced by the common name"],
    optionsUr: ["صرف ہائفن سے جوڑا جاتا ہے", "الگ الگ انڈر لائن کیا جاتا ہے", "مکمل بڑے حروف میں لکھا جاتا ہے", "عام نام سے بدل دیا جاتا ہے"],
    correct: 1,
    explanationEn: "In handwriting, each part of the scientific name is underlined separately.",
    explanationUr: "ہاتھ سے لکھتے وقت سائنسی نام کے ہر حصے کو الگ انڈر لائن کیا جاتا ہے۔",
  },
  {
    stemEn: "Potato and tomato belong to the same:",
    stemUr: "آلو اور ٹماٹر ایک ہی _____ سے تعلق رکھتے ہیں:",
    optionsEn: ["Species", "Genus (Solanum)", "Family of insects", "Kingdom of viruses"],
    optionsUr: ["نوع", "جنس (Solanum)", "کیڑوں کا خاندان", "وائرسز کی مملکت"],
    correct: 1,
    explanationEn: "Both potato (Solanum tuberosum) and tomato (Solanum esculentum / Solanum lycopersicum) share the genus Solanum.",
    explanationUr: "آلو (Solanum tuberosum) اور ٹماٹر (Solanum esculentum / Solanum lycopersicum) دونوں کی جنس Solanum ہے۔",
  },
];

async function resolveBioChapter(db: Db) {
  const curriculum = (await db.select().from(curricula).where(eq(curricula.slug, "ptb")).limit(1))[0];
  if (!curriculum) throw new Error("PTB curriculum missing");
  const grade = (
    await db
      .select()
      .from(grades)
      .where(and(eq(grades.curriculumId, curriculum.id), eq(grades.slug, "9")))
      .limit(1)
  )[0];
  if (!grade) throw new Error("PTB Class 9 missing");
  let subject = (
    await db
      .select()
      .from(subjects)
      .where(and(eq(subjects.gradeId, grade.id), eq(subjects.slug, "biology")))
      .limit(1)
  )[0];
  if (!subject) {
    subject = (
      await db
        .insert(subjects)
        .values({
          gradeId: grade.id,
          slug: "biology",
          nameEn: "Biology",
          nameAr: "الأحياء",
          nameUr: "حیاتیات",
        })
        .returning()
    )[0];
  }
  let chapter = (
    await db
      .select()
      .from(chapters)
      .where(and(eq(chapters.subjectId, subject.id), eq(chapters.slug, "biodiversity")))
      .limit(1)
  )[0];
  if (!chapter) {
    chapter = (
      await db
        .insert(chapters)
        .values({
          subjectId: subject.id,
          slug: "biodiversity",
          nameEn: "Biodiversity",
          nameAr: "التنوع الحيوي",
          nameUr: "حیاتیاتی تنوع",
          sortOrder: 2,
          smartSyllabusStatus: "included",
        })
        .returning()
    )[0];
  } else if (chapter.sortOrder !== 2 || chapter.nameEn !== "Biodiversity") {
    await db
      .update(chapters)
      .set({ nameEn: "Biodiversity", sortOrder: 2, smartSyllabusStatus: "included" })
      .where(eq(chapters.id, chapter.id));
  }
  return { curriculum, subject, chapter };
}

export async function seedBio9Chapter2(db: Db, instituteId: string) {
  if (BIO9_CH2_MCQS.length !== 42) {
    throw new Error(`Expected 42 Biology Chapter 2 MCQs, found ${BIO9_CH2_MCQS.length}`);
  }
  const node = await resolveBioChapter(db);
  const questionIds: string[] = [];

  for (const item of BIO9_CH2_MCQS) {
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
      questionTypeId: await questionTypeId("mcq"),
      difficulty: "medium" as const,
      marks: 1,
      stemEn: item.stemEn,
      stemUr: item.stemUr,
      optionsEn: [...item.optionsEn],
      optionsUr: [...item.optionsUr],
      correctOptionIndex: item.correct,
      answerKeyEn: item.optionsEn[item.correct],
      answerKeyUr: item.optionsUr[item.correct],
      explanationEn: item.explanationEn,
      boardTag: "PTB",
      isCustom: false,
      syllabusTags: ["smart_syllabus_2027", "ptb-9-biology-biodiversity"],
      smartSyllabusStatus: "included" as const,
      smartSyllabus2027: true,
    };
    const row = existing
      ? (await db.update(questions).set(values).where(eq(questions.id, existing.id)).returning())[0]
      : (await db.insert(questions).values(values).returning())[0];
    questionIds.push(row.id);

    const answerValues = {
      questionId: row.id,
      correctOptionIndex: item.correct,
      correctOptionLetter: LETTERS[item.correct],
      answerKeyEn: item.optionsEn[item.correct],
      answerKeyUr: item.optionsUr[item.correct],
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

  const title = "PTB Class 9 Biology — Chapter 2: Biodiversity (42 MCQs)";
  const existingExam = (await db.select().from(mockExams).where(eq(mockExams.accessCode, "BIO9-CH2")).limit(1))[0];
  const examValues = {
    instituteId,
    title,
    curriculumId: node.curriculum.id,
    language: "en" as const,
    durationMinutes: 45,
    totalMarks: 42,
    shuffleQuestions: false,
    accessCode: "BIO9-CH2",
    isActive: true,
  };
  const exam = existingExam
    ? (await db.update(mockExams).set(examValues).where(eq(mockExams.id, existingExam.id)).returning())[0]
    : (await db.insert(mockExams).values(examValues).returning())[0];

  for (const [index, questionId] of questionIds.entries()) {
    const link = (
      await db
        .select()
        .from(mockExamQuestions)
        .where(and(eq(mockExamQuestions.mockExamId, exam.id), eq(mockExamQuestions.questionId, questionId)))
        .limit(1)
    )[0];
    if (!link) {
      await db.insert(mockExamQuestions).values({
        mockExamId: exam.id,
        questionId,
        sortOrder: index + 1,
        marks: 1,
      });
    } else {
      await db
        .update(mockExamQuestions)
        .set({ sortOrder: index + 1, marks: 1 })
        .where(and(eq(mockExamQuestions.mockExamId, exam.id), eq(mockExamQuestions.questionId, questionId)));
    }
  }

  return { questionCount: questionIds.length, examId: exam.id };
}

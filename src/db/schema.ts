import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "admin",
  "sub_admin",
  "teacher",
  "student",
  "platform",
]);
export const difficultyEnum = pgEnum("difficulty", ["easy", "medium", "hard"]);
export const paperMediumEnum = pgEnum("paper_medium", [
  "en",
  "ur",
  "ar",
  "dual_en_ur",
  "dual_en_ar",
]);
export const layoutModeEnum = pgEnum("layout_mode", ["1-P", "2-P"]);
export const paperStatusEnum = pgEnum("paper_status", ["draft", "published"]);
export const mockLanguageEnum = pgEnum("mock_language", ["en", "ar", "ur"]);
export const bloomLevelEnum = pgEnum("bloom_level", [
  "remember",
  "understand",
  "apply",
  "analyze",
]);
export const syllabusProfileTypeEnum = pgEnum("syllabus_profile_type", [
  "alp",
  "pairing_scheme",
  "gcc_blueprint",
  "board_blueprint",
]);
export const smartSyllabusStatusEnum = pgEnum("smart_syllabus_status", [
  "included",
  "partial",
  "excluded",
]);
export const knowledgeSourceTypeEnum = pgEnum("knowledge_source_type", [
  "book_image",
  "past_paper_image",
  "syllabus_text",
  "raw_text",
]);
export const knowledgeSourceStatusEnum = pgEnum("knowledge_source_status", [
  "pending",
  "processed",
  "failed",
]);
export const draftStatusEnum = pgEnum("draft_status", [
  "pending_review",
  "approved",
  "rejected",
]);

export const institutes = pgTable("institutes", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  country: text("country").notNull(),
  logoUrl: text("logo_url"),
  phone: text("phone"),
  subscriptionPlan: text("subscription_plan").notNull().default("pro"),
  subscriptionExpiresAt: timestamp("subscription_expires_at", {
    withTimezone: true,
  }).notNull(),
  maxPapersQuota: integer("max_papers_quota").notNull().default(50),
  plan: text("plan"),
  accountStatus: text("account_status").notNull().default("trial"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  paymentSubmittedAt: timestamp("payment_submitted_at", { withTimezone: true }),
  paymentReference: text("payment_reference"),
  paymentAmount: numeric("payment_amount", { precision: 12, scale: 2 }),
  activatedAt: timestamp("activated_at", { withTimezone: true }),
  renewsAt: timestamp("renews_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: userRoleEnum("role").notNull().default("teacher"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("users_email_uidx").on(t.email),
    index("users_institute_idx").on(t.instituteId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_uidx").on(t.tokenHash),
    index("sessions_user_idx").on(t.userId),
  ],
);

export const countries = pgTable(
  "countries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    isoCode: text("iso_code").notNull(),
    nameEn: text("name_en").notNull(),
    nameUr: text("name_ur").notNull(),
    nameAr: text("name_ar").notNull(),
  },
  (t) => [uniqueIndex("countries_iso_code_uidx").on(t.isoCode)],
);

export const curricula = pgTable(
  "curricula",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(),
    countryId: uuid("country_id")
      .notNull()
      .references(() => countries.id),
    nameEn: text("name_en").notNull(),
    nameAr: text("name_ar").notNull(),
    nameUr: text("name_ur").notNull(),
  },
  (t) => [
    uniqueIndex("curricula_slug_uidx").on(t.slug),
    index("curricula_country_idx").on(t.countryId),
  ],
);

export const questionTypes = pgTable(
  "question_types",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull(),
    nameEn: text("name_en").notNull(),
    nameUr: text("name_ur").notNull(),
    nameAr: text("name_ar").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [uniqueIndex("question_types_code_uidx").on(t.code)],
);

export const grades = pgTable(
  "grades",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    curriculumId: uuid("curriculum_id")
      .notNull()
      .references(() => curricula.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    nameEn: text("name_en").notNull(),
    nameAr: text("name_ar").notNull(),
    nameUr: text("name_ur").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    ownerInstituteId: uuid("owner_institute_id").references(() => institutes.id, {
      onDelete: "set null",
    }),
  },
  (t) => [
    uniqueIndex("grades_curriculum_slug_uidx").on(t.curriculumId, t.slug),
    index("grades_curriculum_idx").on(t.curriculumId),
    index("grades_owner_institute_idx").on(t.ownerInstituteId),
  ],
);

export const subjects = pgTable(
  "subjects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    gradeId: uuid("grade_id")
      .notNull()
      .references(() => grades.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    nameEn: text("name_en").notNull(),
    nameAr: text("name_ar").notNull(),
    nameUr: text("name_ur").notNull(),
  },
  (t) => [
    uniqueIndex("subjects_grade_slug_uidx").on(t.gradeId, t.slug),
    index("subjects_grade_idx").on(t.gradeId),
  ],
);

export const subjectQuestionTypes = pgTable(
  "subject_question_types",
  {
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    questionTypeId: uuid("question_type_id")
      .notNull()
      .references(() => questionTypes.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.subjectId, t.questionTypeId] }),
    index("subject_question_types_type_idx").on(t.questionTypeId),
  ],
);

export const chapters = pgTable(
  "chapters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    nameEn: text("name_en").notNull(),
    nameAr: text("name_ar").notNull(),
    nameUr: text("name_ur").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    smartSyllabusStatus: smartSyllabusStatusEnum("smart_syllabus_status")
      .notNull()
      .default("included"),
  },
  (t) => [
    uniqueIndex("chapters_subject_slug_uidx").on(t.subjectId, t.slug),
    index("chapters_subject_idx").on(t.subjectId),
  ],
);

export const questions = pgTable(
  "questions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    curriculumId: uuid("curriculum_id")
      .notNull()
      .references(() => curricula.id, { onDelete: "cascade" }),
    questionTypeId: uuid("question_type_id")
      .notNull()
      .references(() => questionTypes.id),
    difficulty: difficultyEnum("difficulty").notNull().default("medium"),
    marks: integer("marks").notNull().default(1),
    stemEn: text("stem_en").notNull(),
    stemUr: text("stem_ur"),
    stemAr: text("stem_ar"),
    optionsEn: jsonb("options_en").$type<string[] | null>(),
    optionsUr: jsonb("options_ur").$type<string[] | null>(),
    optionsAr: jsonb("options_ar").$type<string[] | null>(),
    correctOptionIndex: integer("correct_option_index"),
    answerKeyEn: text("answer_key_en"),
    answerKeyUr: text("answer_key_ur"),
    answerKeyAr: text("answer_key_ar"),
    explanationEn: text("explanation_en"),
    explanationAr: text("explanation_ar"),
    boardTag: text("board_tag"),
    isCustom: boolean("is_custom").notNull().default(false),
    sloId: uuid("slo_id").references(() => learningOutcomes.id, { onDelete: "set null" }),
    syllabusTags: text("syllabus_tags").array().notNull().default([]),
    smartSyllabusStatus: smartSyllabusStatusEnum("smart_syllabus_status")
      .notNull()
      .default("included"),
    smartSyllabus2027: boolean("smart_syllabus_2027").notNull().default(false),
    importBatchId: uuid("import_batch_id").references(() => importBatches.id, { onDelete: "set null" }),
    ownerScope: text("owner_scope").notNull().default("global"),
    instituteId: uuid("institute_id").references(() => institutes.id, { onDelete: "restrict" }),
    sourceBranchId: uuid("source_branch_id"),
    branchShareMode: text("branch_share_mode").notNull().default("institute"),
    normalizedStemHash: text("normalized_stem_hash"),
    stemHashCanonical: boolean("stem_hash_canonical").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("questions_chapter_idx").on(t.chapterId),
    index("questions_curriculum_idx").on(t.curriculumId),
    index("questions_type_id_idx").on(t.questionTypeId),
    index("questions_difficulty_idx").on(t.difficulty),
    index("questions_slo_idx").on(t.sloId),
    index("questions_import_batch_idx").on(t.importBatchId),
    index("questions_institute_idx").on(t.instituteId),
    index("questions_owner_scope_idx").on(t.ownerScope),
  ],
);

export const importBatches = pgTable(
  "import_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fileName: text("file_name").notNull(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "restrict" }),
    kind: text("kind").notNull(),
    rowCount: integer("row_count").notNull().default(0),
    updatedCount: integer("updated_count").notNull().default(0),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedBy: uuid("removed_by").references(() => users.id, { onDelete: "set null" }),
    jobId: uuid("job_id"),
    instituteId: uuid("institute_id").references(() => institutes.id, { onDelete: "set null" }),
    ownerScope: text("owner_scope").notNull().default("global"),
  },
  (t) => [
    index("import_batches_created_at_idx").on(t.createdAt),
    index("import_batches_chapter_idx").on(t.chapterId),
    index("import_batches_created_by_idx").on(t.createdBy),
    index("import_batches_job_idx").on(t.jobId),
    index("import_batches_institute_idx").on(t.instituteId),
  ],
);

export const questionAnswers = pgTable(
  "question_answers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    correctOptionIndex: integer("correct_option_index"),
    correctOptionLetter: text("correct_option_letter"),
    answerKeyEn: text("answer_key_en"),
    answerKeyUr: text("answer_key_ur"),
    answerKeyAr: text("answer_key_ar"),
    explanationEn: text("explanation_en"),
    explanationUr: text("explanation_ur"),
    explanationAr: text("explanation_ar"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("question_answers_question_id_uidx").on(t.questionId)],
);

export const papers = pgTable(
  "papers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    curriculumId: uuid("curriculum_id")
      .notNull()
      .references(() => curricula.id),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    medium: paperMediumEnum("medium").notNull().default("en"),
    layoutMode: layoutModeEnum("layout_mode").notNull().default("1-P"),
    watermarkText: text("watermark_text"),
    showAnswerKey: boolean("show_answer_key").notNull().default(false),
    showOmrSheet: boolean("show_omr_sheet").notNull().default(false),
    totalMarks: integer("total_marks").notNull().default(0),
    status: paperStatusEnum("status").notNull().default("draft"),
    headerJson: jsonb("header_json").$type<Record<string, string> | null>(),
    setCount: integer("set_count").notNull().default(1),
    orPairing: boolean("or_pairing").notNull().default(false),
    answerSpace: text("answer_space").notNull().default("normal"),
    twoUp: boolean("two_up").notNull().default(false),
    showRubric: boolean("show_rubric").notNull().default(false),
    showQr: boolean("show_qr").notNull().default(true),
    studioJson: jsonb("studio_json").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("papers_institute_idx").on(t.instituteId),
    index("papers_curriculum_idx").on(t.curriculumId),
    uniqueIndex("papers_institute_title_uidx").on(t.instituteId, t.title),
  ],
);

export const paperQuestions = pgTable(
  "paper_questions",
  {
    paperId: uuid("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "restrict" }),
    sortOrder: integer("sort_order").notNull().default(0),
    marksOverride: integer("marks_override"),
  },
  (t) => [
    primaryKey({ columns: [t.paperId, t.questionId] }),
    index("paper_questions_paper_idx").on(t.paperId),
  ],
);

export const mockExams = pgTable(
  "mock_exams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    paperId: uuid("paper_id").references(() => papers.id, { onDelete: "set null" }),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    curriculumId: uuid("curriculum_id")
      .notNull()
      .references(() => curricula.id),
    language: mockLanguageEnum("language").notNull().default("en"),
    durationMinutes: integer("duration_minutes").notNull().default(30),
    totalMarks: integer("total_marks").notNull().default(0),
    shuffleQuestions: boolean("shuffle_questions").notNull().default(false),
    accessCode: text("access_code").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("mock_exams_access_code_uidx").on(t.accessCode),
    index("mock_exams_institute_idx").on(t.instituteId),
  ],
);

export const mockExamQuestions = pgTable(
  "mock_exam_questions",
  {
    mockExamId: uuid("mock_exam_id")
      .notNull()
      .references(() => mockExams.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "restrict" }),
    sortOrder: integer("sort_order").notNull().default(0),
    marks: integer("marks").notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.mockExamId, t.questionId] }),
    index("mock_exam_questions_exam_idx").on(t.mockExamId),
  ],
);

export const mockAttempts = pgTable(
  "mock_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    mockExamId: uuid("mock_exam_id")
      .notNull()
      .references(() => mockExams.id, { onDelete: "cascade" }),
    studentName: text("student_name").notNull(),
    studentEmail: text("student_email"),
    studentRoll: text("student_roll"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    score: integer("score"),
    totalMarks: integer("total_marks"),
    percentage: numeric("percentage", { precision: 5, scale: 2 }),
    timeSpentSeconds: integer("time_spent_seconds"),
    breakdownJson: jsonb("breakdown_json").$type<Record<string, unknown> | null>(),
  },
  (t) => [index("mock_attempts_exam_idx").on(t.mockExamId)],
);

export const mockAnswers = pgTable(
  "mock_answers",
  {
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => mockAttempts.id, { onDelete: "cascade" }),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "restrict" }),
    selectedOptionIndex: integer("selected_option_index"),
    isCorrect: boolean("is_correct"),
    flagged: boolean("flagged").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.attemptId, t.questionId] })],
);

export const learningOutcomes = pgTable(
  "learning_outcomes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    titleEn: text("title_en").notNull(),
    titleAr: text("title_ar").notNull(),
    titleUr: text("title_ur").notNull(),
    bloomLevel: bloomLevelEnum("bloom_level").notNull().default("understand"),
    isAlpIncluded: boolean("is_alp_included").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("learning_outcomes_code_uidx").on(t.code),
    index("learning_outcomes_chapter_idx").on(t.chapterId),
  ],
);

export const syllabusProfiles = pgTable(
  "syllabus_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    curriculumId: uuid("curriculum_id")
      .notNull()
      .references(() => curricula.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    nameEn: text("name_en").notNull(),
    nameAr: text("name_ar").notNull(),
    nameUr: text("name_ur").notNull(),
    academicYear: text("academic_year").notNull(),
    profileType: syllabusProfileTypeEnum("profile_type").notNull(),
    descriptionEn: text("description_en"),
    rulesJson: jsonb("rules_json").$type<Record<string, unknown>>().notNull().default({}),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("syllabus_profiles_slug_uidx").on(t.slug),
    index("syllabus_profiles_curriculum_idx").on(t.curriculumId),
  ],
);

export const knowledgeSources = pgTable(
  "knowledge_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    curriculumId: uuid("curriculum_id")
      .notNull()
      .references(() => curricula.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    sourceType: knowledgeSourceTypeEnum("source_type").notNull(),
    fileName: text("file_name"),
    mimeType: text("mime_type"),
    imageDataUrl: text("image_data_url"),
    extractedText: text("extracted_text"),
    status: knowledgeSourceStatusEnum("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("knowledge_sources_institute_idx").on(t.instituteId)],
);

export const aiQuestionDrafts = pgTable(
  "ai_question_drafts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => knowledgeSources.id, { onDelete: "cascade" }),
    chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "set null" }),
    sloId: uuid("slo_id").references(() => learningOutcomes.id, { onDelete: "set null" }),
    questionTypeId: uuid("question_type_id")
      .notNull()
      .references(() => questionTypes.id),
    difficulty: difficultyEnum("difficulty").notNull().default("medium"),
    marks: integer("marks").notNull().default(1),
    stemEn: text("stem_en").notNull(),
    stemUr: text("stem_ur"),
    stemAr: text("stem_ar"),
    optionsEn: jsonb("options_en").$type<string[] | null>(),
    optionsUr: jsonb("options_ur").$type<string[] | null>(),
    optionsAr: jsonb("options_ar").$type<string[] | null>(),
    correctOptionIndex: integer("correct_option_index"),
    answerKeyEn: text("answer_key_en"),
    answerKeyUr: text("answer_key_ur"),
    answerKeyAr: text("answer_key_ar"),
    explanationEn: text("explanation_en"),
    explanationAr: text("explanation_ar"),
    latexValid: boolean("latex_valid").notNull().default(true),
    duplicateScore: real("duplicate_score").notNull().default(0),
    duplicateOfQuestionId: uuid("duplicate_of_question_id").references(() => questions.id, {
      onDelete: "set null",
    }),
    syllabusTags: text("syllabus_tags").array().notNull().default([]),
    status: draftStatusEnum("status").notNull().default("pending_review"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("ai_question_drafts_source_idx").on(t.sourceId),
    index("ai_question_drafts_status_idx").on(t.status),
    uniqueIndex("ai_question_drafts_source_stem_uidx").on(t.sourceId, t.stemEn),
  ],
);

export const readyPapers = pgTable(
  "ready_papers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    curriculumSlug: text("curriculum_slug").notNull(),
    classLabel: text("class_label").notNull(),
    subjectLabel: text("subject_label").notNull(),
    medium: text("medium").notNull().default("en"),
    paperId: uuid("paper_id").references(() => papers.id, { onDelete: "set null" }),
    syllabusSlug: text("syllabus_slug"),
    descriptionEn: text("description_en"),
    isPublic: boolean("is_public").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("ready_papers_slug_uidx").on(t.slug)],
);

export const schools = pgTable(
  "schools",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    nameEn: text("name_en").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("schools_institute_uidx").on(t.instituteId)],
);

export const brandingSettings = pgTable(
  "branding_settings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
    nameEn: text("name_en").notNull(),
    nameUr: text("name_ur").notNull().default(""),
    nameAr: text("name_ar").notNull().default(""),
    tagline: text("tagline"),
    address: text("address"),
    contactWhatsapp: text("contact_whatsapp"),
    logoData: text("logo_data"),
    watermarkText: text("watermark_text"),
    watermarkOpacity: real("watermark_opacity").notNull().default(0.07),
    headerStyle: text("header_style").notNull().default("classic"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("branding_settings_institute_uidx").on(t.instituteId)],
);

export const classSections = pgTable(
  "class_sections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    schoolId: uuid("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    gradeLabel: text("grade_label").notNull(),
    sectionLabel: text("section_label").notNull(),
    academicYear: text("academic_year").notNull().default("2027"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("class_sections_school_name_uidx").on(t.schoolId, t.name)],
);

export const studentEnrollments = pgTable(
  "student_enrollments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classSectionId: uuid("class_section_id")
      .notNull()
      .references(() => classSections.id, { onDelete: "cascade" }),
    studentUserId: uuid("student_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rollNumber: text("roll_number").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("student_enrollments_section_student_uidx").on(t.classSectionId, t.studentUserId)],
);

export const testAssignments = pgTable(
  "test_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classSectionId: uuid("class_section_id")
      .notNull()
      .references(() => classSections.id, { onDelete: "cascade" }),
    mockExamId: uuid("mock_exam_id").references(() => mockExams.id, { onDelete: "set null" }),
    assignedBy: uuid("assigned_by").references(() => users.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("test_assignments_section_idx").on(t.classSectionId)],
);

export const lessonPlans = pgTable(
  "lesson_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    curriculumId: uuid("curriculum_id").references(() => curricula.id, { onDelete: "set null" }),
    chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "set null" }),
    sloId: uuid("slo_id").references(() => learningOutcomes.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    objectives: text("objectives").notNull().default(""),
    activities: text("activities").notNull().default(""),
    assessment: text("assessment").notNull().default(""),
    homework: text("homework").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("lesson_plans_institute_idx").on(t.instituteId),
    uniqueIndex("lesson_plans_institute_title_uidx").on(t.instituteId, t.title),
  ],
);

export const syllabusSchemes = pgTable(
  "syllabus_schemes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    curriculumId: uuid("curriculum_id")
      .notNull()
      .references(() => curricula.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id").references(() => subjects.id, { onDelete: "set null" }),
    profileId: uuid("profile_id").references(() => syllabusProfiles.id, { onDelete: "set null" }),
    slug: text("slug").notNull(),
    nameEn: text("name_en").notNull(),
    kind: text("kind").notNull().default("smart_syllabus"),
    academicYear: text("academic_year").notNull().default("2027"),
    source: text("source").notNull().default("manual"),
    rowsJson: jsonb("rows_json").$type<Record<string, unknown>[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("syllabus_schemes_institute_slug_uidx").on(t.instituteId, t.slug),
    index("syllabus_schemes_institute_idx").on(t.instituteId),
  ],
);

export const freePaperUsage = pgTable(
  "free_paper_usage",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    anonId: text("anon_id").notNull(),
    ipHash: text("ip_hash").notNull(),
    usageDay: date("usage_day").notNull(),
    paperKey: text("paper_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("free_paper_usage_anon_day_paper_uidx").on(t.anonId, t.usageDay, t.paperKey),
    index("free_paper_usage_anon_day_idx").on(t.anonId, t.usageDay),
    index("free_paper_usage_ip_day_idx").on(t.ipHash, t.usageDay),
  ],
);

export const branches = pgTable(
  "branches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("branches_institute_name_uidx").on(t.instituteId, t.name),
    index("branches_institute_idx").on(t.instituteId),
  ],
);

export const branchMemberships = pgTable(
  "branch_memberships",
  {
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.branchId, t.userId] }), index("branch_memberships_user_idx").on(t.userId)],
);

export const importJobs = pgTable(
  "import_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("queued"),
    error: text("error"),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedBy: text("locked_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("import_jobs_status_idx").on(t.status, t.createdAt), index("import_jobs_institute_idx").on(t.instituteId)],
);

export const importFiles = pgTable(
  "import_files",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => importJobs.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    storageKey: text("storage_key").notNull(),
    sha256: text("sha256").notNull(),
    status: text("status").notNull().default("queued"),
    error: text("error"),
    extractedText: text("extracted_text"),
    sheetJson: jsonb("sheet_json").$type<{ name: string; headers: string[]; rows: string[][] } | null>(),
    pageCount: integer("page_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("import_files_job_idx").on(t.jobId)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    ip: text("ip").notNull(),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("login_attempts_email_time_idx").on(t.email, t.attemptedAt),
    index("login_attempts_ip_time_idx").on(t.ip, t.attemptedAt),
  ],
);

export const importPages = pgTable(
  "import_pages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fileId: uuid("file_id")
      .notNull()
      .references(() => importFiles.id, { onDelete: "cascade" }),
    pageNumber: integer("page_number").notNull(),
    status: text("status").notNull().default("queued"),
    textChars: integer("text_chars").notNull().default(0),
    classification: text("classification"),
    error: text("error"),
    pageText: text("page_text"),
    imageStorageKey: text("image_storage_key"),
    pageWidth: real("page_width"),
    pageHeight: real("page_height"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("import_pages_file_page_uidx").on(t.fileId, t.pageNumber)],
);

export const importDrafts = pgTable(
  "import_drafts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => importJobs.id, { onDelete: "cascade" }),
    fileId: uuid("file_id").references(() => importFiles.id, { onDelete: "set null" }),
    pageId: uuid("page_id").references(() => importPages.id, { onDelete: "set null" }),
    localId: text("local_id").notNull(),
    questionNumber: integer("question_number"),
    stemEn: text("stem_en").notNull().default(""),
    optionsEn: jsonb("options_en").$type<string[]>().notNull().default([]),
    correctOptionIndex: integer("correct_option_index"),
    bucket: text("bucket").notNull().default("needs_fix"),
    confidence: integer("confidence").notNull().default(0),
    reasons: jsonb("reasons").$type<string[]>().notNull().default([]),
    duplicateQuestionId: uuid("duplicate_question_id").references(() => questions.id, { onDelete: "set null" }),
    duplicateAction: text("duplicate_action").notNull().default("skip"),
    chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "set null" }),
    source: jsonb("source").$type<Record<string, unknown>>().notNull().default({}),
    reviewStatus: text("review_status").notNull().default("pending"),
    rejectReason: text("reject_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("import_drafts_job_idx").on(t.jobId),
    uniqueIndex("import_drafts_job_local_uidx").on(t.jobId, t.localId),
  ],
);

export const questionReports = pgTable(
  "question_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    sourceScreen: text("source_screen").notNull(),
    reason: text("reason").notNull(),
    details: text("details"),
    status: text("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    index("question_reports_institute_idx").on(t.instituteId),
    index("question_reports_question_idx").on(t.questionId),
    index("question_reports_status_idx").on(t.status),
  ],
);

export const userGuideProgress = pgTable("user_guide_progress", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  currentStep: integer("current_step").notNull().default(1),
  completedSteps: integer("completed_steps").array().notNull().default([]),
  hidden: boolean("hidden").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const academyClasses = pgTable(
  "academy_classes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instituteId: uuid("institute_id")
      .notNull()
      .references(() => institutes.id, { onDelete: "cascade" }),
    gradeId: uuid("grade_id")
      .notNull()
      .references(() => grades.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    level: text("level").notNull(),
    board: text("board").notNull().default("Punjab"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("academy_classes_institute_label_uidx").on(t.instituteId, t.label),
    index("academy_classes_institute_idx").on(t.instituteId),
    uniqueIndex("academy_classes_grade_uidx").on(t.gradeId),
  ],
);

import type { PaperDTO, QuestionDTO } from "@/lib/types";

export function stripQuestionAnswers<T extends QuestionDTO>(question: T): T {
  return {
    ...question,
    correctOptionIndex: null,
    answerKeyEn: null,
    answerKeyUr: null,
    answerKeyAr: null,
    explanationEn: null,
    explanationUr: null,
    explanationAr: null,
  };
}

export function stripPaperAnswers(paper: PaperDTO): PaperDTO {
  return {
    ...paper,
    showAnswerKey: false,
    questions: (paper.questions ?? []).map((question) => stripQuestionAnswers(question)),
  };
}

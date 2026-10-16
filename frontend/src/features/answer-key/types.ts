export type QuestionType =
  | "mcq"
  | "fill_in_the_blank"
  | "true_false"
  | "short_answer"
  | "long_answer"
  | "match_following"
  | "grammar_correction"
  | "math_solution";

export interface ExerciseItem {
  id: string;
  questionNumber: string;
  sectionTitle: string;
  questionText: string;
  options?: string[];
  answer: string;
  explanation?: string;
  questionType: QuestionType;
  difficulty?: "easy" | "medium" | "hard";
  isEdited?: boolean;
}

export interface PageAnswerKey {
  pageNumber: number;
  chapterTitle?: string;
  subject?: string;
  hasExercises: boolean;
  exercises: ExerciseItem[];
  generatedAt?: string;
  mode?: "combined" | "standalone";
}

export interface AnswerKeyStats {
  totalQuestions: number;
  mcqCount: number;
  fillCount: number;
  qaCount: number;
  mathCount: number;
}

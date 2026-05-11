export type UserRole = 'ADMIN' | 'STUDENT';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: any;
}

export interface Exam {
  id: string;
  name: string;
  duration: number;
  totalMarks: number;
  startTime: any;
  endTime: any;
  createdAt: any;
  createdBy: string;
  shuffleOptions?: boolean;
  timePerQuestion?: number; // in seconds
  strictnessLevel?: 'NORMAL' | 'STRICT' | 'ULTRA';
}

export interface Question {
  id: string;
  examId: string;
  text: string;
  options: {
    a: string;
    b: string;
    c: string;
    d: string;
  };
  correctOption: string;
}

export interface ProctorLog {
  id: string;
  studentId: string;
  studentName: string;
  examId: string;
  ipAddress?: string;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  suspiciousFlag: boolean;
  startTime: any;
  endTime?: any;
  violations: { type: string; timestamp: any }[];
  status: 'WAITING' | 'STARTED' | 'SUBMITTED' | 'AUTO_SUBMITTED' | 'TERMINATED';
  currentQuestionIdx: number;
  score: number;
  answers: Record<string, string>;
  questionTimes: Record<string, number>; // questionId -> time taken in seconds
}

export interface Result {
  id: string;
  studentId: string;
  examId: string;
  examName: string;
  score: number;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  percentage: number;
  totalMarks: number;
  submittedAt: any;
}

export type ModuleName = 'home' | 'tasks' | 'finance' | 'wins' | 'sops' | 'review';
export type Collection = 'sops' | 'wins' | 'tasks' | 'finance' | 'reviews';

export interface Sop {
  id: string;
  name: string;
  trigger: string;
  steps: string[];
  doneWhen: string;
  version: number;
  runCount: number;
  lastCompletedAt: string | null;
  checkedSteps: number[];
  createdAt: string;
  updatedAt: string;
}

export interface Win {
  id: string;
  text: string;
  happenedOn: string;
  createdAt: string;
  star: boolean;
}

export interface Task {
  id: string;
  text: string;
  when: string;
  done: boolean;
  createdAt: string;
  completedAt: string | null;
}

export interface Finance {
  id: string;
  date: string;
  amount: number;
  pocket: string;
  covers: number;
  auto: boolean;
  description: string;
  createdAt: string;
}

export interface Review {
  id: string;
  weekStart: string;
  doneSteps: string[];
  finding: string;
  adjustment: string;
  sopPick: string;
  updatedAt: string | null;
}

export interface AppData {
  sops: Sop[];
  wins: Win[];
  tasks: Task[];
  finance: Finance[];
  reviews: Review[];
}

export interface WeekBounds {
  start: string;
  end: string;
  startDate: Date;
}

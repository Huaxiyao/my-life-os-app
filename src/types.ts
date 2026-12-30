export type ModuleName = 'tasks' | 'finance' | 'wins';
export type Collection = ModuleName;

export interface Task {
  id: string;
  text: string;
  when: string;
  done: boolean;
  createdAt: string;
  completedAt: string | null;
}

export interface Win {
  id: string;
  text: string;
  happenedOn: string;
  createdAt: string;
  star: boolean;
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

export interface AppData {
  tasks: Task[];
  wins: Win[];
  finance: Finance[];
}

export interface WeekBounds {
  start: string;
  end: string;
  startDate: Date;
}

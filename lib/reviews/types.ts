export const REACTIONS = ["❤️", "👍", "🙏", "👏", "🔥", "💡", "😮", "😢"] as const;

export const NAME_MAX = 60;
export const MESSAGE_MAX = 2000;

export type Review = {
  id: string;
  author: string;
  message: string;
  date: string;
  replies: Review[];
};

export type Reaction = { emoji: string; count: number; mine: boolean };
export type ReactionMap = Record<string, Reaction[]>;

export type ReviewFormState = { ok?: boolean; error?: string };

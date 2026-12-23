export type RandomNoteLanguage = 'en' | 'bn';

export type RandomNoteKind = 'note' | 'question';

export type RandomNoteMood =
  | 'warm'
  | 'nostalgic'
  | 'rainy'
  | 'travel'
  | 'evening'
  | 'cheerful'
  | 'curious';

export interface RandomPostcardNote {
  id: string;
  lang: RandomNoteLanguage;
  kind: RandomNoteKind;
  mood: RandomNoteMood;
  body: string;
}

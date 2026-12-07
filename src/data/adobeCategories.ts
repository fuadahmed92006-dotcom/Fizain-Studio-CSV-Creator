export interface AdobeCategory {
  id: number;
  name: string;
  shutterstockCategory: string;
}

export const ADOBE_STOCK_CATEGORIES: readonly AdobeCategory[] = [
  { id: 1, name: 'Animals', shutterstockCategory: 'Animals/Wildlife' },
  { id: 2, name: 'Buildings and Architecture', shutterstockCategory: 'Buildings/Landmarks' },
  { id: 3, name: 'Business', shutterstockCategory: 'Business/Finance' },
  { id: 4, name: 'Drinks', shutterstockCategory: 'Food and Drink' },
  { id: 5, name: 'The Environment', shutterstockCategory: 'Nature' },
  { id: 6, name: 'States of Mind', shutterstockCategory: 'Abstract' },
  { id: 7, name: 'Food', shutterstockCategory: 'Food and Drink' },
  { id: 8, name: 'Graphic Resources', shutterstockCategory: 'Backgrounds/Textures' },
  { id: 9, name: 'Hobbies and Leisure', shutterstockCategory: 'Arts' },
  { id: 10, name: 'Industry', shutterstockCategory: 'Industrial' },
  { id: 11, name: 'Landscapes', shutterstockCategory: 'Nature' },
  { id: 12, name: 'Lifestyle', shutterstockCategory: 'People' },
  { id: 13, name: 'People', shutterstockCategory: 'People' },
  { id: 14, name: 'Plants and Flowers', shutterstockCategory: 'Nature' },
  { id: 15, name: 'Culture and Religion', shutterstockCategory: 'Religion' },
  { id: 16, name: 'Science', shutterstockCategory: 'Science' },
  { id: 17, name: 'Social Issues', shutterstockCategory: 'Editorial' },
  { id: 18, name: 'Sports', shutterstockCategory: 'Sports/Recreation' },
  { id: 19, name: 'Technology', shutterstockCategory: 'Technology' },
  { id: 20, name: 'Transport', shutterstockCategory: 'Transportation' },
  { id: 21, name: 'Travel', shutterstockCategory: 'Holidays' },
] as const;

export function getAdobeCategoryName(id: number): string {
  const found = ADOBE_STOCK_CATEGORIES.find((cat) => cat.id === id);
  return found ? found.name : 'Graphic Resources';
}

export function getShutterstockCategoryName(id: number): string {
  const found = ADOBE_STOCK_CATEGORIES.find((cat) => cat.id === id);
  return found ? found.shutterstockCategory : 'Backgrounds/Textures';
}

export function clampAdobeCategoryId(id: unknown): number {
  const parsed = typeof id === 'number' ? Math.round(id) : Number.parseInt(String(id), 10);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 21) {
    return parsed;
  }
  return 8;
}

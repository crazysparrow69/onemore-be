export const NUTRITION_DATA = Symbol('NUTRITION_DATA');

export type NutritionData = {
  removeUserData(userId: string): Promise<void>;
};

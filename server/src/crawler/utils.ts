export async function delay(min: number, max: number): Promise<void> {
  const ms = Math.floor(Math.random() * (max - min) * 1000 + min * 1000);
  return new Promise((r) => setTimeout(r, ms));
}

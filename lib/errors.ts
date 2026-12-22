/** Kullanıcıya gösterilebilecek hata. Bunun dışındaki her hata 500 olarak döner. */
export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

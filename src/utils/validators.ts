export const ID_RE = /^\d+$/;
export const ID_MAX_LENGTH = 10;
export const CODE_LENGTH = 8;

export function validEmployeeId(id: string): string | null {
  const trimmedId = id.trim();

  if (trimmedId.length < 1) {
    return 'Введите ID сотрудника';
  }

  if (!ID_RE.test(trimmedId)) {
    return 'ID состоит только из цифр';
  }

  if (trimmedId.length > ID_MAX_LENGTH) {
    return 'Слишком длинный ID';
  }

  if (Number(trimmedId) <= 0) {
    return 'ID должен быть больше нуля';
  }

  return null;
}

export function isValidEmployeeId(id: string): boolean {
  return validEmployeeId(id) === null;
}

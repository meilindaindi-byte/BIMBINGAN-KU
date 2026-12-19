export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// Token hanya disimpan sementara di memori (bukan localStorage/sessionStorage).
// Persistensi sesi lintas refresh ditangani oleh cookie HttpOnly dari server.
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

function getFallbackErrorMessage(status: number): string {
  switch (status) {
    case 401:
      return 'Sesi Anda telah berakhir atau belum login. Silakan masuk kembali.';
    case 403:
      return 'Akses ditolak. Anda tidak memiliki izin untuk melakukan tindakan ini.';
    case 404:
      return 'Layanan API tidak ditemukan. Periksa konfigurasi deployment server.';
    case 502:
    case 503:
      return 'Layanan database belum siap atau tidak dapat dihubungi. Periksa konfigurasi DATABASE_URL di server.';
    case 500:
      return 'Terjadi gangguan internal pada server. Silakan coba beberapa saat lagi.';
    default:
      return `Terjadi kesalahan saat memproses permintaan (HTTP ${status}).`;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.',
      0
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const message =
      data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : getFallbackErrorMessage(response.status);
    throw new ApiError(message, response.status);
  }

  if (!isJson || data === null) {
    throw new ApiError(
      'Respons server tidak valid (bukan JSON). Pastikan endpoint /api berjalan dengan benar.',
      response.status || 502
    );
  }

  return data as T;
}


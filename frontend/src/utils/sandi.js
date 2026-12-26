export const SYARAT_SANDI = 'Minimal 8 karakter, berisi huruf besar, huruf kecil, dan angka.'

export const sandiKuat = (sandi) => sandi.length >= 8 && /[A-Z]/.test(sandi) && /[a-z]/.test(sandi) && /\d/.test(sandi)

import crypto from 'crypto';
import { v2 as cloudinary } from 'cloudinary';
import { ENV } from '../config/env.js';

export const MAX_REPORT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

/**
 * Projection excluding `fileData` (binary bytes) from list/timeline queries for fast payloads.
 */
export const SAFE_MEDICAL_REPORT_SELECT = {
  id: true,
  diagnosticRequestId: true,
  appointmentId: true,
  patientId: true,
  doctorId: true,
  clinicId: true,
  testName: true,
  testType: true,
  originalFileName: true,
  storageKey: true,
  storageProvider: true,
  cloudinaryPublicId: true,
  cloudinaryResourceType: true,
  fileMimeType: true,
  fileSizeBytes: true,
  fileChecksumSha256: true,
  technicianNotes: true,
  uploadedByUserId: true,
  reportDate: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type DetectedReportFormat = {
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  extension: 'pdf' | 'jpg' | 'png' | 'webp';
  cloudinaryResourceType: 'raw' | 'image';
};

/**
 * Inspects true file magic bytes rather than trusting client-supplied MIME headers or extensions.
 */
export function detectAndValidateMedicalFile(buffer: Buffer): DetectedReportFormat {
  if (!buffer || buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (buffer.length > MAX_REPORT_FILE_BYTES) {
    throw new Error('File size exceeds the 15 MB security limit.');
  }

  // 1. PDF: "%PDF-" (25 50 44 46 2D) anywhere within first 1024 bytes (standard PDF spec offset)
  const headerSlice = buffer.subarray(0, Math.min(1024, buffer.length));
  if (headerSlice.includes(Buffer.from('%PDF-'))) {
    return {
      mimeType: 'application/pdf',
      extension: 'pdf',
      cloudinaryResourceType: 'raw',
    };
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return {
      mimeType: 'image/png',
      extension: 'png',
      cloudinaryResourceType: 'image',
    };
  }

  // 3. JPEG: FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return {
      mimeType: 'image/jpeg',
      extension: 'jpg',
      cloudinaryResourceType: 'image',
    };
  }

  // 4. WebP: "RIFF" .... "WEBP"
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).equals(Buffer.from('RIFF')) &&
    buffer.subarray(8, 12).equals(Buffer.from('WEBP'))
  ) {
    return {
      mimeType: 'image/webp',
      extension: 'webp',
      cloudinaryResourceType: 'image',
    };
  }

  throw new Error(
    'Invalid file format detected. Only genuine PDF, JPG, PNG, or WebP medical reports are allowed.'
  );
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    ENV.CLOUDINARY_CLOUD_NAME && ENV.CLOUDINARY_API_KEY && ENV.CLOUDINARY_API_SECRET
  );
}

function configureCloudinary() {
  cloudinary.config({
    cloud_name: ENV.CLOUDINARY_CLOUD_NAME,
    api_key: ENV.CLOUDINARY_API_KEY,
    api_secret: ENV.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export interface StoredReportPayload {
  storageProvider: 'cloudinary' | 'postgres';
  storageKey: string;
  cloudinaryPublicId: string | null;
  cloudinaryResourceType: 'raw' | 'image' | null;
  fileData: Buffer | null;
  fileMimeType: string;
  fileSizeBytes: number;
  fileChecksumSha256: string;
  normalizedFileName: string;
}

export async function storeDiagnosticReportBinary(params: {
  buffer: Buffer;
  originalFileName: string;
  clinicId: string;
  reportUuid: string;
}): Promise<StoredReportPayload> {
  const detected = detectAndValidateMedicalFile(params.buffer);
  const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');

  const safeBase = params.originalFileName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.[^.]+$/, '');
  const normalizedFileName = `${safeBase || 'Medical_Report'}.${detected.extension}`;
  const year = new Date().getFullYear();

  if (isCloudinaryConfigured()) {
    configureCloudinary();
    const folder = `abjaon-reports/${params.clinicId}/${year}`;
    // Raw files keep extension inside public_id so Cloudinary preserves the exact format
    const rawPublicIdStem = `${params.reportUuid}_${safeBase || 'report'}`;
    const publicId =
      detected.cloudinaryResourceType === 'raw'
        ? `${rawPublicIdStem}.${detected.extension}`
        : rawPublicIdStem;

    const uploadRes = await new Promise<{ public_id: string; resource_type: string }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder,
            public_id: publicId,
            resource_type: detected.cloudinaryResourceType,
            type: 'private',
            overwrite: false,
          },
          (error, result) => {
            if (error || !result) {
              return reject(error || new Error('Cloudinary upload returned empty response'));
            }
            resolve({
              public_id: result.public_id,
              resource_type: result.resource_type,
            });
          }
        );
        stream.end(params.buffer);
      }
    );

    return {
      storageProvider: 'cloudinary',
      storageKey: uploadRes.public_id,
      cloudinaryPublicId: uploadRes.public_id,
      cloudinaryResourceType: detected.cloudinaryResourceType,
      fileData: null,
      fileMimeType: detected.mimeType,
      fileSizeBytes: params.buffer.length,
      fileChecksumSha256: sha256,
      normalizedFileName,
    };
  }

  // Persistent PostgreSQL binary fallback when Cloudinary credentials are not yet configured
  const storageKey = `reports/${params.clinicId}/${year}/${params.reportUuid}_${normalizedFileName}`;
  return {
    storageProvider: 'postgres',
    storageKey,
    cloudinaryPublicId: null,
    cloudinaryResourceType: null,
    fileData: params.buffer,
    fileMimeType: detected.mimeType,
    fileSizeBytes: params.buffer.length,
    fileChecksumSha256: sha256,
    normalizedFileName,
  };
}

function computeFileSignature(reportId: string, storageKey: string, expiresAtSec: number): string {
  return crypto
    .createHmac('sha256', ENV.JWT_ACCESS_SECRET)
    .update(`${reportId}:${storageKey}:${expiresAtSec}`)
    .digest('hex');
}

export function verifySignedReportToken(params: {
  reportId: string;
  storageKey: string;
  expiresAtSec: number;
  signature: string;
}): boolean {
  if (!Number.isFinite(params.expiresAtSec) || params.expiresAtSec < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = computeFileSignature(params.reportId, params.storageKey, params.expiresAtSec);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(params.signature || '', 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function generateSignedReportDownloadUrl(params: {
  reportId: string;
  storageKey: string;
  storageProvider: string;
  cloudinaryPublicId: string | null;
  cloudinaryResourceType: string | null;
  fileMimeType: string;
  requestOrigin: string;
  expiresInSeconds?: number;
}): { url: string; expiresInSeconds: number } {
  const ttl = params.expiresInSeconds ?? 900; // 15 minutes
  const expiresAtSec = Math.floor(Date.now() / 1000) + ttl;

  if (
    params.storageProvider === 'cloudinary' &&
    params.cloudinaryPublicId &&
    isCloudinaryConfigured()
  ) {
    configureCloudinary();
    const resourceType = (params.cloudinaryResourceType as 'raw' | 'image') || 'raw';
    const format =
      resourceType === 'raw'
        ? ''
        : params.fileMimeType === 'image/png'
        ? 'png'
        : params.fileMimeType === 'image/webp'
        ? 'webp'
        : 'jpg';

    const signedCloudinaryUrl = cloudinary.utils.private_download_url(
      params.cloudinaryPublicId,
      format,
      {
        resource_type: resourceType,
        type: 'private',
        expires_at: expiresAtSec,
        attachment: false,
      }
    );

    return { url: signedCloudinaryUrl, expiresInSeconds: ttl };
  }

  const sig = computeFileSignature(params.reportId, params.storageKey, expiresAtSec);
  const cleanOrigin = params.requestOrigin.replace(/\/$/, '');
  return {
    url: `${cleanOrigin}/api/v1/diagnostics/reports/${params.reportId}/file?expires=${expiresAtSec}&sig=${sig}`,
    expiresInSeconds: ttl,
  };
}

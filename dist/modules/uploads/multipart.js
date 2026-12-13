import { mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import multer from 'multer';
import { AppError } from '../../errors/app-error.js';
const MiB = 1024 * 1024;
const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
async function imageType(file) {
    const handle = await open(file.path, 'r');
    try {
        const { buffer, bytesRead } = await handle.read(Buffer.alloc(12), 0, 12, 0);
        const png = bytesRead >= 8 && buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
        const jpeg = bytesRead >= 3 && buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
        const webp = bytesRead >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
        const type = png ? 'image/png' : jpeg ? 'image/jpeg' : webp ? 'image/webp' : undefined;
        if (!type || file.mimetype !== type)
            throw new AppError(415, 'Invalid profile picture signature');
        return type;
    }
    finally {
        await handle.close();
    }
}
// Assignment 3 - Question 41: Setup Multer
// Assignment 3 - Question 44: Handle Multer
// Assignment 3 - Question 50: Modify Multer
export async function withUpload(req, res, profile, operation) {
    const maxBytes = (profile ? 2 : 25) * MiB;
    const directory = await mkdtemp(join(tmpdir(), 'social-upload-'));
    const controller = new AbortController();
    const onClose = () => { if (!res.writableFinished)
        controller.abort(); };
    res.once('close', onClose);
    if (res.destroyed)
        onClose();
    try {
        const parse = multer({
            dest: directory,
            // Busboy emits the limit event when the threshold is reached.
            limits: { fileSize: maxBytes + 1, files: 1, fields: 0, parts: 2 },
            fileFilter: (_req, file, callback) => {
                if (profile && !imageTypes.has(file.mimetype))
                    return callback(new AppError(415, 'Use PNG, JPEG or WebP'));
                callback(null, true);
            },
        }).single('file');
        await new Promise((resolve, reject) => parse(req, res, error => {
            if (!error)
                return resolve();
            if (error instanceof AppError)
                return reject(error);
            if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE')
                return reject(new AppError(413, 'File too large'));
            reject(new AppError(400, 'Invalid multipart upload'));
        }));
        if (!req.file?.size)
            throw new AppError(400, 'A nonempty file is required');
        if (req.file.size > maxBytes)
            throw new AppError(413, 'File too large');
        controller.signal.throwIfAborted();
        return await operation(req.file.path, profile ? await imageType(req.file) : 'application/octet-stream', controller);
    }
    finally {
        res.off('close', onClose);
        await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
}
//# sourceMappingURL=multipart.js.map
import { timingSafeEqual } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { MAX_PREFIX_REMOVAL_ROUNDS, UPLOAD_FORMATS } from '../media.constants';
import type {
  CreateUploadInput,
  MediaStorage,
  UploadTicket,
  VerifyUploadInput,
} from './media-storage';
import { REMOVED_RESULTS } from '../media.constants';

export type CloudinaryOptions = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  now?: () => number;
};

export type CloudinaryUploader = {
  destroy(
    key: string,
    options: Record<string, unknown>,
  ): Promise<{ result?: unknown }>;
};

export type CloudinaryAdmin = {
  delete_resources_by_prefix(
    prefix: string,
    options: Record<string, unknown>,
  ): Promise<{ partial?: unknown }>;
};

export class CloudinaryStorage implements MediaStorage {
  private readonly now: () => number;

  constructor(
    private readonly options: CloudinaryOptions,
    private readonly uploader: CloudinaryUploader = cloudinary.uploader,
    private readonly admin: CloudinaryAdmin = cloudinary.api,
  ) {
    this.now = options.now ?? Date.now;
  }

  createUpload(input: CreateUploadInput): UploadTicket {
    const signed = {
      allowed_formats: UPLOAD_FORMATS.join(','),
      overwrite: 'false',
      public_id: input.key,
      timestamp: String(Math.floor(this.now() / 1000)),
      transformation: `c_limit,h_${String(input.maxSide)},w_${String(input.maxSide)}`,
    };
    return {
      url: `https://api.cloudinary.com/v1_1/${this.options.cloudName}/image/upload`,
      fields: {
        ...signed,
        api_key: this.options.apiKey,
        signature: this.sign(signed),
      },
    };
  }

  verifyUpload(input: VerifyUploadInput): boolean {
    const expected = Buffer.from(
      this.sign({ public_id: input.key, version: input.version }),
    );
    const received = Buffer.from(input.signature);
    return (
      expected.length === received.length && timingSafeEqual(expected, received)
    );
  }

  async remove(key: string): Promise<void> {
    const response = await this.uploader.destroy(key, this.removalOptions());
    if (
      typeof response.result !== 'string' ||
      !REMOVED_RESULTS.includes(response.result)
    ) {
      throw new Error('Cloudinary did not delete the file');
    }
  }

  async removeByPrefix(prefix: string): Promise<void> {
    for (let round = 0; round < MAX_PREFIX_REMOVAL_ROUNDS; round += 1) {
      const response = await this.admin.delete_resources_by_prefix(
        prefix,
        this.removalOptions(),
      );
      if (response.partial !== true) {
        return;
      }
    }
    throw new Error('Cloudinary did not finish deleting the files');
  }

  private removalOptions(): Record<string, unknown> {
    return {
      resource_type: 'image',
      invalidate: true,
      cloud_name: this.options.cloudName,
      api_key: this.options.apiKey,
      api_secret: this.options.apiSecret,
    };
  }

  private sign(params: Record<string, string | number>): string {
    return cloudinary.utils.api_sign_request(params, this.options.apiSecret);
  }
}

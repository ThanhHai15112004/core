import { SetMetadata, type CustomDecorator } from '@nestjs/common';

export const MODULE_OWNER_KEY = 'core:moduleOwner';

/** Gắn tên module sở hữu trực tiếp lên Controller hoặc Route handler để Global Guard kiểm tra bật/tắt. */
export const ModuleOwner = (moduleName: string): CustomDecorator<string> =>
  SetMetadata(MODULE_OWNER_KEY, moduleName.trim().toLowerCase());

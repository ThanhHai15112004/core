import { codesApi } from '../../codes/services/codes.api';

/** Facade API thống nhất cho phân hệ Danh mục mã (`/admin/codes`). */
export const adminCodesApi = {
  listCodeTypes: codesApi.listCodeTypes,
  syncManifests: codesApi.syncManifests,
  createCodeType: codesApi.createCodeType,
  updateCodeType: codesApi.updateCodeType,
  listCodeValues: codesApi.listCodeValues,
  createCodeValue: codesApi.createCodeValue,
  updateCodeValue: codesApi.updateCodeValue,
  deleteCodeValue: codesApi.deleteCodeValue,
  checkCodeValueUsage: codesApi.checkCodeValueUsage,
  exportCodes: codesApi.exportCodes,
  downloadImportTemplate: codesApi.downloadImportTemplate,
  bulkImportCodes: codesApi.bulkImportCodes,
};

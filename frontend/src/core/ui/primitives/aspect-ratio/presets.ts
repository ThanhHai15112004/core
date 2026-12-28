export type AspectRatioPresetId = '1:1' | '4:5' | '3:2' | '4:3' | '16:9' | '9:16' | '21:9';
export type AspectRatioValue = AspectRatioPresetId | 'custom';

export interface AspectRatioPreset {
  id: AspectRatioPresetId;
  label: string;
  width: number;
  height: number;
  ratio: number;
  /** Kích thước icon khung mini (px) để phản ánh đúng tỉ lệ trực quan trên thanh chọn. */
  iconWidth: number;
  iconHeight: number;
}

export const ASPECT_RATIO_PRESETS: readonly AspectRatioPreset[] = [
  { id: '1:1', label: '1:1', width: 1024, height: 1024, ratio: 1, iconWidth: 13, iconHeight: 13 },
  { id: '4:5', label: '4:5', width: 896, height: 1152, ratio: 4 / 5, iconWidth: 11, iconHeight: 14 },
  { id: '3:2', label: '3:2', width: 1280, height: 832, ratio: 3 / 2, iconWidth: 15, iconHeight: 10 },
  { id: '4:3', label: '4:3', width: 1152, height: 896, ratio: 4 / 3, iconWidth: 14, iconHeight: 11 },
  { id: '16:9', label: '16:9', width: 1344, height: 768, ratio: 16 / 9, iconWidth: 16, iconHeight: 9 },
  { id: '9:16', label: '9:16', width: 768, height: 1344, ratio: 9 / 16, iconWidth: 9, iconHeight: 16 },
  { id: '21:9', label: '21:9', width: 1536, height: 640, ratio: 21 / 9, iconWidth: 17, iconHeight: 8 },
];

export interface AspectRatioSelection {
  id: AspectRatioValue;
  width: number;
  height: number;
  ratio: number;
}

import React from 'react';
import DataManager from '../components/DataManager.jsx';
import { fmt, hours, transmissionLabel } from '../services/api.js';

export const transmissionOptions = [{ value: 'manual', label: 'Số sàn' }, { value: 'automatic', label: 'Số tự động' }];
export const licenseOptions = ['B1', 'B2', 'B'].map(value => ({ value, label: value }));
const quota = (key, label, integer = true, min = 0) => ({ key, label, type: 'number', integer, step: integer ? 1 : '0.01', min, required: true, default: min > 0 ? "" : 0 });
const fields = [
  { key: 'code', label: 'Mã chương trình', required: true },
  { key: 'name', label: 'Tên chương trình', required: true },
  { key: 'license_class', label: 'Hạng / tên khóa', type: 'select', options: licenseOptions, required: true },
  { key: 'transmission', label: 'Hộp số', type: 'select', options: transmissionOptions, required: true },
  { key: 'version', label: 'Phiên bản chương trình', required: true, help: 'Ví dụ: K2026-01. Nên tạo mã mới khi đổi chỉ tiêu.' },
  quota('target_km', 'Km DAT bắt buộc', false, 0.01), quota('target_minutes', 'Phút DAT bắt buộc', true, 1),
  quota('yard_km', 'Km sân tập', false), quota('yard_minutes', 'Phút sân tập'), quota('cabin_minutes', 'Phút cabin'), quota('theory_minutes', 'Phút lý thuyết'),
  { key: 'active', label: 'Đang áp dụng', type: 'checkbox', default: true }
];
const columns = [
  { key: 'code', label: 'Mã' }, { key: 'name', label: 'Chương trình' }, { key: 'license_class', label: 'Hạng' },
  { key: 'transmission', label: 'Hộp số', render: r => transmissionLabel(r.transmission) }, { key: 'version', label: 'Phiên bản' },
  { key: 'target_km', label: 'Km DAT', render: r => fmt(r.target_km) }, { key: 'target_minutes', label: 'Giờ DAT', render: r => hours(r.target_minutes) }
];
export default function Programs({ profile }) {
  return <DataManager title="Chương trình đào tạo" description="Cấu hình riêng B1/B2 theo từng phiên bản. Hãy nhập chỉ tiêu đã xác minh; hồ sơ đã ghi danh giữ nguyên chỉ tiêu cũ." table="programs" fields={fields} columns={columns} canWrite={profile.role === 'admin'} searchKeys={['code','name','version','license_class']} filterKey="license_class" filterOptions={licenseOptions} detail={r => <div className="dt-detail-grid"><p>Sân tập: {fmt(r.yard_km)} km / {hours(r.yard_minutes)}</p><p>Cabin: {hours(r.cabin_minutes)}</p><p>Lý thuyết: {hours(r.theory_minutes)}</p><p>DAT: {fmt(r.target_km)} km / {hours(r.target_minutes)}</p></div>} />;
}

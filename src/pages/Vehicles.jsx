import React from 'react';
import DataManager from '../components/DataManager.jsx';
import { transmissionLabel } from '../services/api.js';
import { transmissionOptions } from './Programs.jsx';
const fields = [
  { key: 'plate', label: 'Biển số xe', required: true }, { key: 'model', label: 'Tên / dòng xe' }, { key: 'dat_device', label: 'Mã máy DAT' },
  { key: 'transmission', label: 'Hộp số', type: 'select', options: transmissionOptions, required: true },
  { key: 'notes', label: 'Ghi chú', type: 'textarea' }, { key: 'active', label: 'Sẵn sàng đào tạo', type: 'checkbox' }
];
const columns = [{ key: 'plate', label: 'Biển số' }, { key: 'model', label: 'Dòng xe' }, { key: 'transmission', label: 'Hộp số', render: r => transmissionLabel(r.transmission) }, { key: 'dat_device', label: 'Mã máy DAT' }];
export default function Vehicles({ profile }) {
  return <DataManager title="Quản lý phương tiện" description="Cập nhật 3 xe có sẵn, mã thiết bị DAT và loại hộp số. Xe ngừng hoạt động không được xếp lịch mới." table="vehicles" fields={fields} columns={columns} canWrite={profile.role === 'admin'} searchKeys={['plate','model','dat_device']} filterKey="transmission" filterOptions={transmissionOptions} detail={r => <p>Ghi chú: {r.notes || '—'}</p>} />;
}

import React from 'react';
import DataManager from '../components/DataManager.jsx';
const fields = [
  { key: 'code', label: 'Mã giáo viên', required: true }, { key: 'name', label: 'Họ và tên', required: true },
  { key: 'email', label: 'Email nhận thông báo', type: 'email' }, { key: 'phone', label: 'Điện thoại', type: 'tel' }, { key: 'birth_date', label: 'Ngày sinh', type: 'date' },
  { key: 'qualification', label: 'Chuyên môn / giấy phép dạy' }, { key: 'max_shifts', label: 'Giới hạn ca/ngày', type: 'number', integer: true, min: 1, max: 3, default: 2, required: true },
  { key: 'notes', label: 'Ghi chú', type: 'textarea' }, { key: 'active', label: 'Đang hoạt động', type: 'checkbox' }
];
const columns = [{ key: 'code', label: 'Mã GV' }, { key: 'name', label: 'Họ tên' }, { key: 'phone', label: 'Điện thoại' }, { key: 'email', label: 'Email' }, { key: 'qualification', label: 'Chuyên môn' }, { key: 'max_shifts', label: 'Ca tối đa/ngày' }];
export default function Teachers({ profile }) {
  return <DataManager title="Quản lý giáo viên" description="Cập nhật 8 hồ sơ có sẵn rồi kích hoạt. Giới hạn ca được dùng để xếp lịch." table="teachers" fields={fields} columns={columns} canWrite={profile.role === 'admin'} searchKeys={['code','name','phone','qualification']} detail={r => <><p>Ngày sinh: {r.birth_date || '—'}</p><p>Ghi chú: {r.notes || '—'}</p></>} />;
}

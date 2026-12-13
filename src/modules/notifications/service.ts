import { Notification } from '../../models/notification.js';
import { AppError } from '../../errors/app-error.js';

// Question 5 - Recipient inbox and unseen count
export function inbox(recipient_id: string, skip: number, limit: number) {
  return Notification.find({ recipient_id }).sort({ created_at: -1, _id: -1 }).skip(skip).limit(limit);
}
export function unseen(recipient_id: string) {
  return Notification.countDocuments({ recipient_id, is_read: false });
}

// Question 5 - Mark one or all as seen
export async function markSeen(recipient_id: string, _id: string) {
  const item = await Notification.findOneAndUpdate({ recipient_id, _id }, { is_read: true }, { returnDocument: 'after' });
  if (!item) throw new AppError(404, 'Notification not found');
  return item;
}
export async function markAllSeen(recipient_id: string) {
  return (await Notification.updateMany({ recipient_id, is_read: false }, { is_read: true })).modifiedCount;
}

// Question 5 - Delete an owned notification
export async function remove(recipient_id: string, _id: string) {
  if (!(await Notification.deleteOne({ recipient_id, _id })).deletedCount) throw new AppError(404, 'Notification not found');
  return true;
}

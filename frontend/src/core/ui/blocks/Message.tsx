import React from 'react';
import { Bot, Terminal, User } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';
import { Avatar, AvatarFallback, AvatarImage } from '../primitives/avatar';
import { AttachmentList, type AttachmentItem } from './attachment';
import { Bubble, BubbleContent } from './bubble';
import { CopyButton } from './CopyButton';
import { RelativeTime } from './RelativeTime';

export type MessageRole = 'user' | 'assistant' | 'system';

export interface MessageProps extends React.ComponentProps<'article'> {
  role: MessageRole;
  /** Tên người gửi; bỏ trống sẽ lấy nhãn mặc định theo vai trò. */
  author?: string;
  avatarSrc?: string;
  avatarFallback?: string;
  timestamp?: string | number | Date;
  attachments?: readonly AttachmentItem[];
  /** Nội dung văn bản thuần để bật nút sao chép nhanh. */
  copyText?: string;
  streaming?: boolean;
  align?: 'auto' | 'start';
  actions?: React.ReactNode;
}

/** Khối tin nhắn chuẩn cho Chat, AI Assistant, Ticket hỗ trợ và Nhật ký tương tác. */
export function Message({
  role,
  author,
  avatarSrc,
  avatarFallback,
  timestamp,
  attachments,
  copyText,
  streaming = false,
  align = 'auto',
  actions,
  className,
  children,
  ...props
}: MessageProps) {
  const { t } = useLocale();
  const isUserRight = align === 'auto' && role === 'user';
  const defaultAuthor =
    role === 'user' ? t('ui.message.you') : role === 'assistant' ? t('ui.message.assistant') : t('ui.message.system');
  const displayAuthor = author ?? defaultAuthor;

  const RoleIcon = role === 'user' ? User : role === 'assistant' ? Bot : Terminal;

  return (
    <article
      data-slot="message"
      data-role={role}
      className={cn(
        'group/message flex w-full gap-2.5',
        isUserRight ? 'flex-row-reverse' : 'flex-row',
        className,
      )}
      {...props}
    >
      <Avatar size="sm" className="mt-0.5 shrink-0">
        {avatarSrc && <AvatarImage src={avatarSrc} alt={displayAuthor} />}
        <AvatarFallback
          className={cn(
            role === 'user' && 'bg-primary text-primary-fg',
            role === 'system' && 'bg-panel-3 text-muted',
          )}
        >
          {avatarFallback ?? <RoleIcon className="size-3.5" />}
        </AvatarFallback>
      </Avatar>

      <div
        className={cn(
          'flex min-w-0 max-w-[85%] flex-col gap-1',
          isUserRight ? 'items-end' : 'items-start',
        )}
      >
        <div className="flex items-center gap-2 px-0.5 text-2xs text-muted">
          <span className="font-medium text-fg-2">{displayAuthor}</span>
          {timestamp !== undefined && <RelativeTime value={timestamp} className="text-2xs text-faint" />}
        </div>

        <Bubble role={role} streaming={streaming}>
          <BubbleContent>{children}</BubbleContent>
        </Bubble>

        {attachments && attachments.length > 0 && (
          <AttachmentList items={attachments} variant="chip" className="mt-0.5" />
        )}

        {(copyText || actions) && (
          <div className="flex items-center gap-1 opacity-0 transition-opacity duration-[var(--duration-fast)] group-hover/message:opacity-100 focus-within:opacity-100">
            {copyText && <CopyButton value={copyText} label={t('ui.message.copyMessage')} />}
            {actions}
          </div>
        )}
      </div>
    </article>
  );
}

export function MessageList({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="message-list" className={cn('flex flex-col gap-4', className)} {...props} />;
}

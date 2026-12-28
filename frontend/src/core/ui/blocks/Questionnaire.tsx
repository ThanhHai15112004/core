import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useLocale } from '../../i18n/index';
import { Badge } from '../primitives/badge';
import { Button } from '../primitives/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../primitives/card';
import { Checkbox } from '../primitives/checkbox';
import { FieldError } from '../primitives/field';
import { Input } from '../primitives/input';
import { Label } from '../primitives/label';
import { Progress } from '../primitives/progress';
import { RadioGroup, RadioGroupItem } from '../primitives/radio-group';
import { Textarea } from '../primitives/textarea';

export interface QuestionnaireOption {
  value: string;
  label: string;
  description?: string;
}

export interface QuestionnaireQuestion {
  id: string;
  title: string;
  description?: string;
  type: 'single' | 'multiple' | 'text' | 'textarea' | 'scale';
  required?: boolean;
  options?: readonly QuestionnaireOption[];
  placeholder?: string;
  scaleMin?: number;
  scaleMax?: number;
}

export type QuestionnaireValue = string | string[] | number;
export type QuestionnaireAnswers = Record<string, QuestionnaireValue>;

export interface QuestionnaireProps {
  title?: string;
  description?: string;
  questions: readonly QuestionnaireQuestion[];
  mode?: 'stepper' | 'list';
  initialAnswers?: QuestionnaireAnswers;
  onSubmit?: (answers: QuestionnaireAnswers) => void;
  submitLabel?: string;
  className?: string;
}

function isAnswered(val: QuestionnaireValue | undefined): boolean {
  if (val === undefined) return false;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'number') return true;
  return val.trim().length > 0;
}

/** Bộ câu hỏi khảo sát / làm rõ yêu cầu / wizard thu thập cấu hình (hỗ trợ chế độ stepper & list). */
export function Questionnaire({
  title,
  description,
  questions,
  mode = 'stepper',
  initialAnswers,
  onSubmit,
  submitLabel,
  className,
}: QuestionnaireProps) {
  const { t } = useLocale();
  const [answers, setAnswers] = useState<QuestionnaireAnswers>(() => ({ ...(initialAnswers ?? {}) }));
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const visibleQuestions = useMemo(
    () => (mode === 'stepper' ? (questions[step] ? [questions[step]!] : []) : questions),
    [mode, questions, step],
  );

  const progress = questions.length > 0 ? Math.round(((step + 1) / questions.length) * 100) : 100;

  const setAnswer = (id: string, value: QuestionnaireValue) => {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    setErrors((prev) => (prev[id] ? { ...prev, [id]: false } : prev));
  };

  const toggleMulti = (id: string, optionValue: string) => {
    const current = Array.isArray(answers[id]) ? (answers[id] as string[]) : [];
    const next = current.includes(optionValue)
      ? current.filter((v) => v !== optionValue)
      : [...current, optionValue];
    setAnswer(id, next);
  };

  const validateQuestions = (list: readonly QuestionnaireQuestion[]): boolean => {
    const nextErrors: Record<string, boolean> = {};
    let valid = true;
    for (const q of list) {
      if (q.required && !isAnswered(answers[q.id])) {
        nextErrors[q.id] = true;
        valid = false;
      }
    }
    if (!valid) setErrors((prev) => ({ ...prev, ...nextErrors }));
    return valid;
  };

  const handleNext = () => {
    if (!validateQuestions(visibleQuestions)) return;
    setStep((s) => Math.min(questions.length - 1, s + 1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const listToValidate = mode === 'stepper' ? visibleQuestions : questions;
    if (!validateQuestions(listToValidate)) return;
    setSubmitted(true);
    onSubmit?.(answers);
  };

  if (submitted) {
    return (
      <Card data-slot="questionnaire" className={cn('animate-enter-up', className)}>
        <CardContent className="flex items-center gap-3 py-5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ok-bg text-ok-fg">
            <CheckCircle2 className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-fg">{t('ui.questionnaire.completed')}</div>
            {title && <div className="truncate text-xs text-muted">{title}</div>}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} data-slot="questionnaire" className={className}>
      <Card>
        {(title || description || mode === 'stepper') && (
          <CardHeader className="border-b border-border">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                {title && <CardTitle>{title}</CardTitle>}
                {description && <CardDescription>{description}</CardDescription>}
              </div>
              {mode === 'stepper' && questions.length > 1 && (
                <Badge variant="outline" size="xs" className="font-mono tabular-nums">
                  {t('ui.questionnaire.stepOf', { current: step + 1, total: questions.length })}
                </Badge>
              )}
            </div>
            {mode === 'stepper' && questions.length > 1 && <Progress value={progress} size="xs" className="mt-2" />}
          </CardHeader>
        )}

        <CardContent className="space-y-5">
          {visibleQuestions.map((q) => {
            const val = answers[q.id];
            const hasError = Boolean(errors[q.id]);
            const scaleMin = q.scaleMin ?? 1;
            const scaleMax = q.scaleMax ?? 5;

            return (
              <div key={q.id} className="space-y-2.5 animate-enter-up">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-fg">{q.title}</div>
                    {q.description && <p className="text-xs text-muted">{q.description}</p>}
                  </div>
                  <Badge variant="soft" size="xs">
                    {q.required ? t('ui.questionnaire.required') : t('ui.questionnaire.optional')}
                  </Badge>
                </div>

                {q.type === 'single' && q.options && (
                  <RadioGroup
                    value={typeof val === 'string' ? val : ''}
                    onValueChange={(next) => setAnswer(q.id, next)}
                    className="grid gap-2"
                  >
                    {q.options.map((opt) => {
                      const optId = `${q.id}-${opt.value}`;
                      const checked = val === opt.value;
                      return (
                        <Label
                          key={opt.value}
                          htmlFor={optId}
                          className={cn(
                            'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors',
                            checked ? 'border-primary bg-accent-soft/50' : 'border-border bg-panel-2/40 hover:border-border-strong',
                          )}
                        >
                          <RadioGroupItem id={optId} value={opt.value} className="mt-0.5" />
                          <span className="min-w-0 flex-1 space-y-0.5">
                            <span className="block text-sm font-medium text-fg">{opt.label}</span>
                            {opt.description && <span className="block text-xs font-normal text-muted">{opt.description}</span>}
                          </span>
                        </Label>
                      );
                    })}
                  </RadioGroup>
                )}

                {q.type === 'multiple' && q.options && (
                  <div className="grid gap-2">
                    {q.options.map((opt) => {
                      const optId = `${q.id}-${opt.value}`;
                      const checked = Array.isArray(val) && val.includes(opt.value);
                      return (
                        <Label
                          key={opt.value}
                          htmlFor={optId}
                          className={cn(
                            'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors',
                            checked ? 'border-primary bg-accent-soft/50' : 'border-border bg-panel-2/40 hover:border-border-strong',
                          )}
                        >
                          <Checkbox id={optId} checked={checked} onCheckedChange={() => toggleMulti(q.id, opt.value)} className="mt-0.5" />
                          <span className="min-w-0 flex-1 space-y-0.5">
                            <span className="block text-sm font-medium text-fg">{opt.label}</span>
                            {opt.description && <span className="block text-xs font-normal text-muted">{opt.description}</span>}
                          </span>
                        </Label>
                      );
                    })}
                  </div>
                )}

                {q.type === 'text' && (
                  <Input
                    value={typeof val === 'string' ? val : ''}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    placeholder={q.placeholder}
                    aria-invalid={hasError}
                  />
                )}

                {q.type === 'textarea' && (
                  <Textarea
                    value={typeof val === 'string' ? val : ''}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    placeholder={q.placeholder}
                    aria-invalid={hasError}
                  />
                )}

                {q.type === 'scale' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {Array.from({ length: scaleMax - scaleMin + 1 }, (_, i) => scaleMin + i).map((num) => {
                      const active = val === num;
                      return (
                        <Button
                          key={num}
                          type="button"
                          variant={active ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setAnswer(q.id, num)}
                          className="min-w-9 font-mono tabular-nums"
                        >
                          {num}
                        </Button>
                      );
                    })}
                  </div>
                )}

                {hasError && <FieldError>{t('ui.questionnaire.required')}</FieldError>}
              </div>
            );
          })}
        </CardContent>

        <CardFooter className="justify-between border-t border-border">
          <div>
            {mode === 'stepper' && step > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))}>
                <ChevronLeft />
                <span>{t('ui.questionnaire.previous')}</span>
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {mode === 'stepper' && step < questions.length - 1 ? (
              <Button type="button" variant="default" size="sm" onClick={handleNext}>
                <span>{t('ui.questionnaire.next')}</span>
                <ChevronRight />
              </Button>
            ) : (
              <Button type="submit" variant="default" size="sm">
                {submitLabel ?? t('ui.questionnaire.submit')}
              </Button>
            )}
          </div>
        </CardFooter>
      </Card>
    </form>
  );
}

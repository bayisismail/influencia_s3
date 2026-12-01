"use client";

import { useState } from "react";
import { btnGhost, field } from "@/components/admin/ui";
import {
  CUSTOM_REGISTRATION_FIELD_TYPES,
  type CustomRegistrationField,
  type CustomRegistrationFieldType,
} from "@/modules/registration/form-config";

const TYPE_LABELS: Record<CustomRegistrationFieldType, string> = {
  short_answer: "Short answer",
  paragraph: "Paragraph",
  dropdown: "Dropdown",
  multiple_choice: "Multiple choice",
  checkboxes: "Checkboxes",
  yes_no: "Yes / No",
  number: "Number",
  date: "Date",
};

const OPTION_TYPES = new Set<CustomRegistrationFieldType>(["dropdown", "multiple_choice", "checkboxes"]);

export function CustomRegistrationQuestions({ initialFields }: { initialFields: CustomRegistrationField[] }) {
  const [questions, setQuestions] = useState(initialFields);
  const orderedQuestions = questions.map((question, index) => ({ ...question, order: index + 1 }));

  const update = (id: string, changes: Partial<CustomRegistrationField>) => {
    setQuestions((current) => current.map((question) => question.id === id ? { ...question, ...changes } : question));
  };

  const move = (index: number, offset: number) => {
    setQuestions((current) => {
      const target = index + offset;
      if (target < 0 || target >= current.length) return current;
      const reordered = [...current];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered;
    });
  };

  const addQuestion = () => {
    if (questions.length >= 20) return;
    const newId = crypto.randomUUID();
    setQuestions((current) => current.length >= 20 ? current : [...current, {
      id: newId,
      type: "short_answer",
      label: "Untitled question",
      hint: "",
      required: false,
      options: [],
      order: current.length + 1,
    }]);
  };

  const changeType = (question: CustomRegistrationField, type: CustomRegistrationFieldType) => {
    const options = type === "yes_no"
      ? ["No", "Yes"]
      : OPTION_TYPES.has(type)
        ? OPTION_TYPES.has(question.type) ? question.options : ["Option 1", "Option 2"]
        : [];
    update(question.id, { type, options });
  };

  const updateOption = (question: CustomRegistrationField, index: number, value: string) => {
    const options = [...question.options];
    options[index] = value;
    update(question.id, { options });
  };

  const removeQuestion = (id: string) => setQuestions((current) => current.filter((question) => question.id !== id));

  return (
    <section>
      <h2 className="font-serif text-xl">Custom questions</h2>
      <p className="mb-3 text-xs text-charcoal/60">
        Add up to 20 questions. Choice questions support editable options; each question can be reordered, edited, or removed.
      </p>
      <input type="hidden" name="customFields" value={JSON.stringify(orderedQuestions)} />
      <div className="space-y-3">
        {orderedQuestions.map((question, index) => (
          <fieldset key={question.id} className="space-y-4 rounded-xl border border-charcoal/10 p-4">
            <legend className="sr-only">Custom question {index + 1}</legend>
            <div className="grid gap-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(12rem,1fr)]">
              <label className="text-sm">Question
                <input
                  value={question.label}
                  onChange={(event) => update(question.id, { label: event.target.value })}
                  maxLength={80}
                  required
                  className={`${field} mt-1`}
                />
              </label>
              <label className="text-sm">Question type
                <select
                  value={question.type}
                  onChange={(event) => changeType(question, event.target.value as CustomRegistrationFieldType)}
                  className={`${field} mt-1`}
                >
                  {CUSTOM_REGISTRATION_FIELD_TYPES.map((type) => <option key={type} value={type}>{TYPE_LABELS[type]}</option>)}
                </select>
              </label>
              <label className="text-sm sm:col-span-2">Help text
                <input
                  value={question.hint}
                  onChange={(event) => update(question.id, { hint: event.target.value })}
                  maxLength={180}
                  className={`${field} mt-1`}
                />
              </label>
            </div>

            {OPTION_TYPES.has(question.type) && (
              <div>
                <p className="mb-2 text-sm font-medium">Answer options</p>
                <div className="space-y-2">
                  {question.options.map((option, optionIndex) => (
                    <div key={`${question.id}-${optionIndex}`} className="flex items-center gap-2">
                      <input
                        value={option}
                        onChange={(event) => updateOption(question, optionIndex, event.target.value)}
                        maxLength={100}
                        required
                        aria-label={`Option ${optionIndex + 1}`}
                        className={field}
                      />
                      <button
                        type="button"
                        disabled={question.options.length <= 2}
                        onClick={() => update(question.id, { options: question.options.filter((_, i) => i !== optionIndex) })}
                        className={btnGhost}
                        aria-label={`Remove option ${optionIndex + 1}`}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={question.options.length >= 30}
                  onClick={() => {
                    let number = 1;
                    const existing = new Set(question.options.map((option) => option.toLowerCase()));
                    while (existing.has(`option ${number}`.toLowerCase())) number += 1;
                    update(question.id, { options: [...question.options, `Option ${number}`] });
                  }}
                  className={`${btnGhost} mt-2`}
                >
                  Add option
                </button>
              </div>
            )}

            {question.type === "yes_no" && <p className="text-xs text-charcoal/60">Yes/No questions use fixed No and Yes options.</p>}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-charcoal/10 pt-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={question.required}
                  onChange={(event) => update(question.id, { required: event.target.checked })}
                />
                Required
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={index === 0} onClick={() => move(index, -1)} className={btnGhost}>Move up</button>
                <button type="button" disabled={index === orderedQuestions.length - 1} onClick={() => move(index, 1)} className={btnGhost}>Move down</button>
                <button type="button" onClick={() => removeQuestion(question.id)} className={btnGhost}>Remove question</button>
              </div>
            </div>
          </fieldset>
        ))}
      </div>
      <button type="button" disabled={questions.length >= 20} onClick={addQuestion} className={`${btnGhost} mt-3`}>
        Add question
      </button>
    </section>
  );
}

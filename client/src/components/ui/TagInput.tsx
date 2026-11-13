import { Plus, X } from "lucide-react";
import { useState } from "react";
import { IconButton } from "./Button";
import { TextField } from "./TextField";

interface TagInputProps {
  // The box's label, like "Add a skill".
  label: string;
  hint?: string;
  tags: string[];
  // The most tags; the box closes at it.
  max: number;
  maxLength?: number;
  onAdd: (tag: string) => void;
  onRemove: (index: number) => void;
}

// Tags with remove buttons, and a box that adds one on Enter or with its + button.
export function TagInput({ label, hint, tags, max, maxLength, onAdd, onRemove }: TagInputProps) {
  const [text, setText] = useState("");
  const full = tags.length >= max;

  function add() {
    const tag = text.trim();
    if (!tag) return;
    onAdd(tag);
    setText("");
  }

  return (
    <div className="space-y-3">
      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {tags.map((tag, index) => (
            <li
              key={index}
              className="inline-flex max-w-full items-center gap-1 rounded-md bg-canvas py-1 pr-1 pl-2.5 text-sm text-ink ring-1 ring-line ring-inset"
            >
              <span className="min-w-0 wrap-break-word">{tag}</span>
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                title={`Remove ${tag}`}
                onClick={() => onRemove(index)}
                className="shrink-0 rounded p-0.5 text-muted hover:bg-line-soft hover:text-ink"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <TextField
        label={label}
        hint={full ? `You can add up to ${max}.` : hint}
        value={text}
        maxLength={maxLength}
        disabled={full}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          add();
        }}
        trailing={
          !full && (
            <IconButton label="Add" onClick={add}>
              <Plus aria-hidden className="size-4" />
            </IconButton>
          )
        }
      />
    </div>
  );
}

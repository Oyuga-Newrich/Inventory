import { ChoiceField } from "@/components/choice-field";
import { Field, inputClass } from "@/components/ui";

export function ListedField({
  label,
  name,
  options,
  defaultValue = "",
  placeholder,
  suggestions,
}: {
  label: string;
  name: string;
  options: string[];
  defaultValue?: string;
  placeholder?: string;
  suggestions?: string[];
}) {
  const choices =
    defaultValue && !options.some((option) => option.toLowerCase() === defaultValue.toLowerCase())
      ? [defaultValue, ...options]
      : options;

  if (choices.length === 0) {
    return (
      <Field label={label}>
        <input
          name={name}
          required
          defaultValue={defaultValue}
          placeholder={placeholder}
          list={suggestions ? `${name}-suggestions` : undefined}
          className={inputClass}
        />
        {suggestions ? (
          <datalist id={`${name}-suggestions`}>
            {suggestions.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        ) : null}
      </Field>
    );
  }

  return (
    <Field label={label}>
      <ChoiceField
        name={name}
        label={label}
        defaultValue={defaultValue || choices[0]}
        options={choices.map((choice) => ({ value: choice, label: choice }))}
      />
    </Field>
  );
}

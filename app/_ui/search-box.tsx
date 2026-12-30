import styles from "./ui.module.css";

export function SearchBox({
  label,
  value,
  busy,
  onChange,
}: {
  label: string;
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className={styles.search} role="search">
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        maxLength={100}
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        // Results come while typing. In a form, Enter would send the form.
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        className={styles.input}
      />
      <span className={styles.note} role="status">
        {busy && "Searching…"}
      </span>
    </div>
  );
}

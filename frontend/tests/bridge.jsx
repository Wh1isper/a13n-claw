// The Service supplies this virtual module in production. Keep its data and
// routing hooks real; substitute only the Console host and visual primitives.
import React, { createContext, useContext } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
export {
  useMutation,
  useQuery,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
export { useTranslation } from "react-i18next";
export { React, Link, useNavigate, useParams, useSearchParams };

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
export const useAccess = () => {
  const { admin } = useContext(AppContext);
  return { can: (verb) => verb !== "admin" || admin };
};
export const useToast = () => ({ add() {} });
export const bridgeVersion = 1;

const Container = ({ children }) => <div>{children}</div>;
export const Sections = Container;
export const IconTile = Container;
export const CopyButton = () => <button type="button">Copy</button>;
export const CopyableId = ({ value }) => <code>{value}</code>;
export const NotFoundPage = ({ title, description, actions }) => (
  <main>
    <h1>{title}</h1>
    <p>{description}</p>
    {actions}
  </main>
);
export const ResourceIdentity = ({ name, description, to }) => (
  <Link to={to}>
    <span>{name}</span> {description && <span>{description}</span>}
  </Link>
);
export const StatusPill = ({ children, ...props }) => (
  <span {...props}>{children}</span>
);
export const StatePill = ({ label, state }) => (
  <span data-state={state}>{label}</span>
);
export function useTabParam(tabs) {
  const [search, setSearch] = useSearchParams();
  const requested = search.get("tab");
  return [
    tabs.includes(requested) ? requested : tabs[0],
    (next) =>
      setSearch(
        (current) => {
          const result = new URLSearchParams(current);
          if (next === tabs[0]) result.delete("tab");
          else result.set("tab", next);
          return result;
        },
        { replace: true },
      ),
  ];
}
export const Toolbar = ({
  search,
  searchLabel,
  onSearchChange,
  filters,
  children,
}) => (
  <div>
    {onSearchChange && (
      <input
        type="search"
        aria-label={searchLabel}
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
      />
    )}
    {filters}
    {children}
  </div>
);
export const FormSection = ({ title, description, children }) => (
  <section>
    <h3>{title}</h3>
    {description && <p>{description}</p>}
    {children}
  </section>
);
export const ListRows = Container;
export const ListRowsEmpty = Container;
export const ListRow = ({ name, secondary, control, actions }) => (
  <div>
    {name}
    {secondary}
    {control}
    {actions}
  </div>
);
export const ReadOnlyField = ({ label, children }) => (
  <div>
    {label}
    {children}
  </div>
);
export const CollectionFooter = ({ count, children }) => (
  <footer>
    {count}
    {children}
  </footer>
);
export const Rail = Container;
export const RailSection = Container;
export const RailRow = ({ label, children }) => (
  <div>
    {label} {children}
  </div>
);
export const DetailLayout = ({ children, rail }) => (
  <div>
    {children}
    {rail}
  </div>
);
export const DetailPage = ({
  header,
  back,
  backLabel,
  children,
  tabs,
  tab,
  onTabChange,
  rail,
}) => (
  <main>
    {back && <Link to={back}>{backLabel}</Link>}
    {header}
    {tabs && (
      <div role="tablist">
        {tabs.map(({ value, label }) => (
          <button
            key={value}
            role="tab"
            aria-selected={value === tab}
            onClick={() => onTabChange(value)}
          >
            {label}
          </button>
        ))}
      </div>
    )}
    {children}
    {rail}
  </main>
);
export const DetailHeader = ({
  name,
  status,
  description,
  resourceKey,
  actions,
}) => (
  <header>
    <h1>{name}</h1>
    {status}
    {description && <p>{description}</p>}
    {resourceKey && <code>{resourceKey}</code>}
    {actions}
  </header>
);
export const Page = ({ title, titleAction, actions, toolbar, children }) => (
  <main>
    <h1>{title}</h1>
    {titleAction}
    {actions}
    {toolbar}
    {children}
  </main>
);
export const Section = ({ title, actions, children }) => (
  <section>
    <h2>{title}</h2>
    {actions}
    {children}
  </section>
);
export const Loading = () => <span>Loading</span>;
export const ErrorPage = ({ error }) => <p role="alert">{error.message}</p>;
export const ErrorNotice = ErrorPage;
export const Empty = ({ title, description, action }) => (
  <div data-empty>
    <h2>{title}</h2>
    {description && <p>{description}</p>}
    {action}
  </div>
);
export const Badge = ({ children }) => <span>{children}</span>;
export const Timestamp = () => null;
export const Pagination = () => null;
export const ResourceTable = ({ columns, items, itemKey, onRowActivate }) => (
  <table>
    <tbody>
      {items.map((row) => (
        <tr key={itemKey?.(row) ?? row.id} onClick={() => onRowActivate?.(row)}>
          {columns.map((column) => (
            <td key={column.label}>{column.render(row)}</td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);
export const Button = ({
  children,
  type = "button",
  onClick,
  disabled,
  render,
}) =>
  render ? (
    React.cloneElement(render, {}, children)
  ) : (
    <button {...{ type, onClick, disabled }}>{children}</button>
  );
export const Input = (props) => <input {...props} />;
export const Textarea = (props) => <textarea {...props} />;
export const FormField = ({ label, children, ...props }) => (
  <label data-slot="field" {...props}>
    {label}
    {children}
  </label>
);
export const FormActions = ({ label = "Save", pending }) => (
  <button type="submit" disabled={pending}>
    {label}
  </button>
);
export const SaveBar = ({
  saveLabel,
  discardLabel,
  pending,
  disabled,
  onDiscard,
}) => (
  <div>
    <button type="button" onClick={onDiscard} disabled={pending}>
      {discardLabel}
    </button>
    <button type="submit" disabled={pending || disabled}>
      {saveLabel}
    </button>
  </div>
);
export const Confirm = ({ trigger, action, onSuccess }) => (
  <button type="button" onClick={() => void action().then(onSuccess)}>
    {trigger}
  </button>
);
export const Switch = ({ checked, onCheckedChange, ...props }) => (
  <input
    {...props}
    type="checkbox"
    checked={checked}
    onChange={(e) => onCheckedChange(e.target.checked)}
  />
);
export const Checkbox = Switch;
export const Select = ({ children }) => <div>{children}</div>;
export const SelectTrigger = Container;
export const SelectValue = Container;
export const SelectPopup = () => null;
export const SelectItem = () => null;
export const ChoiceField = ({ label, value, options, onValueChange }) => (
  <select
    aria-label={label}
    value={value}
    onChange={(e) => onValueChange(e.target.value)}
  >
    {options?.map((item) => (
      <option key={item.value} value={item.value}>
        {item.label}
      </option>
    ))}
  </select>
);
export const SegmentedControl = ChoiceField;
export const SearchPicker = ({ groups, footer, ...props }) => (
  <>
    <ChoiceField
      {...props}
      options={groups.flatMap((group) => group.options)}
    />
    {footer}
  </>
);

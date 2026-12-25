import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { cn } from "../lib/utils";
import { buttonVariants } from "./button";

type Styled<Props> = Omit<Props, "className"> & { className?: string };

const item =
  "flex min-h-swi-touch cursor-pointer items-center gap-2 rounded-swi-tile px-3 font-bold text-swi-ink no-underline outline-none select-none data-highlighted:bg-swi-track focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-swi-primary data-disabled:pointer-events-none data-disabled:opacity-50";

function Menu(props: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root {...props} />;
}

function MenuTrigger({ className, ...props }: Styled<MenuPrimitive.Trigger.Props>) {
  return (
    <MenuPrimitive.Trigger
      data-slot="menu-trigger"
      className={cn(buttonVariants({ variant: "ghost" }), "focus-visible:outline-solid", className)}
      {...props}
    />
  );
}

function MenuContent({ className, ...props }: Styled<MenuPrimitive.Popup.Props>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner align="end" sideOffset={8} className="z-50">
        <MenuPrimitive.Popup
          data-slot="menu-content"
          className={cn(
            "min-w-48 rounded-swi-field border-(length:--swi-border-width) border-swi-border bg-swi-surface p-1.5 shadow-lg outline-none",
            className,
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function MenuItem({ className, ...props }: Styled<MenuPrimitive.Item.Props>) {
  return <MenuPrimitive.Item data-slot="menu-item" className={cn(item, className)} {...props} />;
}

// Takes an href, or the router's link as `render={<Link href="..." />}`: this package does not know
// Next. It closes the menu, since a client-side visit leaves the page's header in place.
function MenuLinkItem({ className, ...props }: Styled<MenuPrimitive.LinkItem.Props>) {
  return <MenuPrimitive.LinkItem data-slot="menu-link-item" closeOnClick className={cn(item, className)} {...props} />;
}

export { Menu, MenuContent, MenuItem, MenuLinkItem, MenuTrigger };

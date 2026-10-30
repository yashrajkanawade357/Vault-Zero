import type { ButtonHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router";
import { disabled, fill, type NbColor } from "./nb";

type Size = "sm" | "md" | "lg";

const sizes: Record<Size, string> = {
  sm: "h-10 px-4 text-sm hover:shadow-[2px_2px_0px_#000]",
  md: "h-12 px-5 text-sm hover:shadow-[2px_2px_0px_#000]",
  lg: "h-14 px-6 text-base hover:shadow-[4px_4px_0px_#000]",
};

const buttonClass = (color: NbColor, size: Size) =>
  `inline-flex items-center justify-center gap-2 border-2 border-black rounded-md font-bold text-black transition-[box-shadow,background-color] ${sizes[size]} ${fill[color]}`;

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { color?: NbColor; size?: Size };

export function Button({ color = "cyan", size = "md", className = "", ...props }: Props) {
  return <button type="button" className={`${buttonClass(color, size)} ${disabled} ${className}`} {...props} />;
}

/** A router link that looks like a Button. */
export function ButtonLink({ color = "cyan", size = "md", className = "", ...props }: LinkProps & { color?: NbColor; size?: Size }) {
  return <Link className={`${buttonClass(color, size)} ${className}`} {...props} />;
}

export function TextButton({ className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`rounded-md px-2 py-1 text-sm font-bold underline decoration-2 underline-offset-4 hover:bg-white ${className}`}
      {...props}
    />
  );
}

import { Link } from "react-router-dom";

export default function RedirectLink({ to, children, className, ...props }) {
    // Check if the link is external
    const isExternal = /^https?:\/\//.test(to) || /^mailto:/.test(to);

    if (isExternal) {
        return (
            <a
                href={to}
                target="_blank"
                rel="noopener noreferrer"
                className={className}
                {...props}
            >
                {children}
            </a>
        );
    }

    return (
        <Link to={to} className={className} {...props}>
            {children}
        </Link>
    );
}

import RedirectLink from "../components/RedirectLink";

const AVAILABLE_ROUTES = [
    {
        path: "/timetable",
        title: "Timetable",
        description: "Access the university timetable platform",
        icon: "📅",
        gradient: "from-blue-500 to-cyan-400"
    },
    {
        path: "https://github.com/ayushs206/thapar-projects",
        title: "GitHub Repository",
        description: "Explore our open source projects",
        icon: "💻",
        gradient: "from-gray-800 to-black"
    },
];

export default function Home() {
    return (
        <div className="min-h-screen bg-slate-900 text-slate-100 font-sans selection:bg-cyan-500 selection:text-white">
            {/* Moving Disclaimer using pure Tailwind */}
            <div className="w-full bg-yellow-400 text-yellow-950 py-2 overflow-hidden relative shadow-lg">
                <div className="whitespace-nowrap animate-[marquee_15s_linear_infinite] flex items-center space-x-4 px-4 font-medium">
                    <span>⚠️ <strong>Disclaimer:</strong> This is not an official website, it's a student's project.</span>
                    <span className="hidden sm:inline">|</span>
                    <span className="hidden sm:inline">⚠️ <strong>Disclaimer:</strong> This is not an official website, it's a student's project.</span>
                    <span className="hidden md:inline">|</span>
                    <span className="hidden md:inline">⚠️ <strong>Disclaimer:</strong> This is not an official website, it's a student's project.</span>
                </div>
            </div>

            <style>
                {`
                @keyframes marquee {
                    0% { transform: translateX(100%); }
                    100% { transform: translateX(-100%); }
                }
                `}
            </style>

            <main className="max-w-6xl mx-auto px-6 py-16 md:py-24 flex flex-col items-center">
                <div className="text-center mb-16 space-y-4">
                    <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-cyan-400 to-emerald-400 drop-shadow-sm">
                        Thapar Projects Hub
                    </h1>
                    <p className="text-slate-400 max-w-2xl mx-auto text-lg md:text-xl">
                        A central portal to navigate through our student-led initiatives, resources, and applications.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 w-full max-w-5xl">
                    {AVAILABLE_ROUTES.map((route, index) => (
                        <RedirectLink
                            key={index}
                            to={route.path}
                            className="group relative flex flex-col h-full bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 hover:border-cyan-500/50 rounded-3xl p-6 transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_10px_40px_-15px_rgba(6,182,212,0.5)] overflow-hidden"
                        >
                            <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${route.gradient} opacity-10 rounded-full blur-2xl group-hover:opacity-30 transition-opacity duration-300 transform translate-x-1/3 -translate-y-1/3`}></div>

                            <div className="text-4xl mb-4 bg-slate-800 w-16 h-16 flex items-center justify-center rounded-2xl border border-slate-700 shadow-inner group-hover:scale-110 transition-transform duration-300">
                                {route.icon}
                            </div>

                            <h2 className="text-xl md:text-2xl font-bold mb-2 text-slate-100 group-hover:text-cyan-400 transition-colors">
                                {route.title}
                            </h2>

                            <p className="text-slate-400 text-sm md:text-base flex-grow">
                                {route.description}
                            </p>

                            <div className="mt-6 flex items-center text-sm font-semibold text-cyan-400 opacity-0 group-hover:opacity-100 transform translate-y-2 group-hover:translate-y-0 transition-all duration-300">
                                Go to Route <span className="ml-2">→</span>
                            </div>
                        </RedirectLink>
                    ))}
                </div>
            </main>
        </div>
    )
}
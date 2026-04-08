import { useEffect } from "react";
import { Route, Routes } from "react-router-dom";

import Home from "./pages/Home.jsx";

export default function App() {

    function TimetableRedirect() {
        useEffect(() => {
            window.location.href = import.meta.env.VITE_TIMETABLE_SITE_URL || "https://owasp-projects-site-timetable.vercel.app";
        }, []);

        return null;
    }
    
    return (
        <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/timetable" element={<TimetableRedirect />} />
        </Routes>
    )
}
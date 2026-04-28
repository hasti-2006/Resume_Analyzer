import React, { useState, useEffect, useRef, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import "./App.css";

// Virtual scrolling component for history list
const VirtualScroll = ({ items, itemHeight, containerHeight, children }) => {
  const [scrollTop, setScrollTop] = useState(0);
  const scrollElementRef = useRef(null);

  const visibleStart = Math.floor(scrollTop / itemHeight);
  const visibleEnd = Math.min(
    visibleStart + Math.ceil(containerHeight / itemHeight) + 1,
    items.length
  );

  const visibleItems = items.slice(visibleStart, visibleEnd);
  const totalHeight = items.length * itemHeight;
  const offsetY = visibleStart * itemHeight;

  const handleScroll = (e) => {
    setScrollTop(e.target.scrollTop);
  };

  return (
    <div
      ref={scrollElementRef}
      style={{
        height: containerHeight,
        overflow: 'auto'
      }}
      onScroll={handleScroll}
    >
      <div style={{ height: totalHeight, position: 'relative' }}>
        <div style={{ transform: `translateY(${offsetY}px)` }}>
          {visibleItems.map((item, index) => 
            children(item, visibleStart + index)
          )}
        </div>
      </div>
    </div>
  );
};

function App() {
  const [resume, setResume] = useState("");
  const [isSaved, setIsSaved] = useState(false);
  const [jobDesc, setJobDesc] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  const [missingSkills, setMissingSkills] = useState([]);
  const [answers, setAnswers] = useState({});
  const [improvedResume, setImprovedResume] = useState("");
  const [originalMatchScore, setOriginalMatchScore] = useState(null);
  const [improvedMatchScore, setImprovedMatchScore] = useState(null);

  const [history, setHistory] = useState([]);
  const [savedResumes, setSavedResumes] = useState([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [showSavedResumesModal, setShowSavedResumesModal] = useState(false);
  const [showQuestionsModal, setShowQuestionsModal] = useState(false);
  const [showSkillLevel, setShowSkillLevel] = useState(false);
  const [selectedSkillLevel, setSelectedSkillLevel] = useState("");

  useEffect(() => {
    const savedResume = localStorage.getItem("user_resume");
    if (savedResume) {
      setResume(savedResume);
      setIsSaved(true);
    }

    const analysisHistory = JSON.parse(
      localStorage.getItem("analysis_history") || "[]",
    );
    setHistory(analysisHistory);

    const saved = JSON.parse(localStorage.getItem("saved_resumes") || "[]");
    setSavedResumes(saved);
  }, []);

  const handleSaveResume = () => {
    if (resume.length < 50) return alert("Please paste full resume!");
    localStorage.setItem("user_resume", resume);
    setIsSaved(true);
  };

  const handleEditResume = () => {
    setIsSaved(false);
  };

  const cleanSkills = (skills) => {
    return skills.filter((skill) => {
      const text = skill.toLowerCase();

      return !(
        text.includes("year") ||
        text.includes("years") ||
        text.includes("experience") ||
        text.includes("exp") ||
        /\d+\s*year/.test(text)
      );
    });
  };

  const calculateMatchScore = async (resumeText, jobDescription) => {
    const prompt = `
    Calculate the match score (0-100%) between this resume and job description.
    Return ONLY a number between 0 and 100.

    Resume:
    ${resumeText}

    Job Description:
    ${jobDescription}
  `;

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${import.meta.env.VITE_GEMINI_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 200 },
          }),
        },
      );

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const score = parseInt(text.match(/\d+/)?.[0] || "0");
      return Math.min(100, Math.max(0, score));
    } catch (err) {
      console.error("Score calculation failed:", err);
      return 0;
    }
  };

  const handleAnalyze = async () => {
    if (jobDesc.length < 30) {
      alert("Enter proper job description!");
      return;
    }

    setLoading(true);
    setResult("");
    setMissingSkills([]);
    setImprovedResume("");
    setOriginalMatchScore(null);
    setImprovedMatchScore(null);

    const prompt = `
    You are an ATS Resume Analyzer.
    Compare the given Resume and Job Description.

    Resume:
    ${resume}

    Job Description:
    ${jobDesc}

    Return ONLY a valid JSON object:
    {
      "analysisText": "## Match Overview\n**Match Score:** X/100\n**Summary:** ...\n## Key Matches\n- ...\n## Missing Requirements\n- ...\n## Suggestions\n1. Resume:\n2. Skills:\n3. Interview:",
      "missingSkills": ["skill1", "skill2"]
    }
  `;

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${import.meta.env.VITE_GEMINI_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
        },
      );

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      const parsed = JSON.parse(text);

      const filteredSkills = cleanSkills(parsed.missingSkills || []);
      setResult(parsed.analysisText || "");
      setMissingSkills(filteredSkills);
      setAnswers({});

      // Extract original match score
      const scoreMatch = parsed.analysisText?.match(/\*\*Match Score:\*\*(\d+)\/100/);
      const originalScore = scoreMatch ? parseInt(scoreMatch[1]) : null;
      setOriginalMatchScore(originalScore);

      const historyItem = {
        id: Date.now(),
        timestamp: new Date().toLocaleString(),
        originalResume: resume,
        jobDescription: jobDesc,
        result: parsed.analysisText,
        originalMatchScore: originalScore,
        missingSkills: filteredSkills,
        answers: {},
        improvedResume: "",
        improvedMatchScore: null,
        improvedResumeGenerated: false,
      };

      const updatedHistory = [historyItem, ...history];
      setHistory(updatedHistory);
      localStorage.setItem("analysis_history", JSON.stringify(updatedHistory));
      setJobDesc("");
      setCurrentQuestionIndex(0);
      if (filteredSkills.length > 0) setShowQuestionsModal(true);
    } catch (err) {
      console.error(err);
      alert("Analysis failed. Check your API key.");
    }

    setLoading(false);
  };

  const handleAnswer = (skill, known, level = "") => {
    setAnswers((prev) => ({
      ...prev,
      [skill]: { known, level },
    }));

    if (known) {
      setShowSkillLevel(true);
      setSelectedSkillLevel("");
    } else {
      moveToNextQuestion();
    }
  };

  const handleSkillLevelSelect = (skill, level) => {
    setSelectedSkillLevel(level);
    setAnswers((prev) => ({
      ...prev,
      [skill]: { known: true, level },
    }));

    setTimeout(() => {
      moveToNextQuestion();
    }, 500);
  };

  const moveToNextQuestion = () => {
    setShowSkillLevel(false);
    setSelectedSkillLevel("");

    if (currentQuestionIndex < missingSkills.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    } else {
      setShowQuestionsModal(false);
      // Save history when all questions are answered but no improved resume generated
      saveToHistory("", null, answers);
    }
  };

  const saveToHistory = (improvedResumeText, improvedScore, formattedAnswers) => {
    if (history.length > 0) {
      const updatedHistory = [...history];
      updatedHistory[0].improvedResume = improvedResumeText || "";
      updatedHistory[0].improvedMatchScore = improvedScore;
      updatedHistory[0].answers = formattedAnswers || answers;
      updatedHistory[0].improvedResumeGenerated = !!improvedResumeText;
      setHistory(updatedHistory);
      localStorage.setItem("analysis_history", JSON.stringify(updatedHistory));
    }
  };

  const handleImproveResume = async () => {
    const formattedAnswers = Object.keys(answers).map((skill) => ({
      skill,
      ...answers[skill],
    }));

    const prompt = `
    You are a professional resume writer.

    User Resume:
    ${resume}

    User Skill Answers:
    ${JSON.stringify(formattedAnswers)}

    Instructions:
    - Generate a COMPLETE improved resume in professional format
    - Only include skills where user said YES
    - Consider their level (Beginner / Intermediate / Pro)
    - Add relevant sections: Professional Summary, Skills, Experience, Education, etc.
    - Enhance existing bullet points with stronger action verbs and quantifiable results
    - Do NOT exaggerate or invent experience
    - Maintain the same structure as a professional resume

    Output a complete, well-formatted resume.
  `;

    try {
      setLoading(true);
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${import.meta.env.VITE_GEMINI_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        },
      );

      const data = await response.json();
      const improvedText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      setImprovedResume(improvedText);

      // Calculate improved match score
      const improvedScore = await calculateMatchScore(
        resume + "\n\n" + improvedText,
        history[0]?.jobDescription || jobDesc
      );
      setImprovedMatchScore(improvedScore);

      saveToHistory(improvedText, improvedScore, formattedAnswers);
    } catch (err) {
      console.error(err);
      alert("Failed to improve resume!");
    } finally {
      setLoading(false);
    }
  };

  const loadHistoryItem = (item) => {
    setJobDesc(item.jobDescription);
    setResult(item.result || item.matchResult);
    setImprovedResume(item.improvedResume || "");
    setOriginalMatchScore(item.originalMatchScore || null);
    setImprovedMatchScore(item.improvedMatchScore || null);
    setMissingSkills([]);
    setAnswers(item.answers || {});
    setCurrentQuestionIndex(0);
    setShowQuestionsModal(false);
  };

  const clearHistory = () => {
    setHistory([]);
    localStorage.removeItem("analysis_history");
  };

  const deleteHistoryItem = (id) => {
    const updatedHistory = history.filter((item) => item.id !== id);
    setHistory(updatedHistory);
    localStorage.setItem("analysis_history", JSON.stringify(updatedHistory));
  };

  const saveImprovedResume = () => {
    if (!improvedResume) return;

    const newSavedResume = {
      id: Date.now(),
      timestamp: new Date().toLocaleString(),
      content: improvedResume,
    };

    const updated = [newSavedResume, ...savedResumes];
    setSavedResumes(updated);
    localStorage.setItem("saved_resumes", JSON.stringify(updated));
    alert("Improved resume saved!");
  };

  const deleteSavedResume = (id) => {
    const updated = savedResumes.filter((item) => item.id !== id);
    setSavedResumes(updated);
    localStorage.setItem("saved_resumes", JSON.stringify(updated));
  };

  const downloadResume = (content, filename) => {
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app-wrapper">
      <header className="main-header">
        <div className="logo-area">Resume Analyzer</div>
        {isSaved && (
          <button className="navbar-edit-btn" onClick={handleEditResume}>
            Edit Resume
          </button>
        )}
      </header>

      <main className="app-container">
        {!isSaved ? (
          <div className="welcome-screen fade-in">
            <h1 className="welcome-title">Welcome to Resume Analyzer</h1>

            <div className="welcome-card card">
              <textarea
                className="input-box large-input"
                value={resume}
                onChange={(e) => setResume(e.target.value)}
                placeholder="Paste your full professional resume here..."
              />
              <button className="primary-btn" onClick={handleSaveResume}>
                Save Resume
              </button>
            </div>
          </div>
        ) : (
          <div className="dashboard-grid fade-in">
            {/* COLUMN 1: Job Description & History */}
            <section className="col col-left">
              <div className="card full-height-card flex-col">
                <h2 className="section-title">Job Description</h2>
                <textarea
                  className="input-box flex-grow"
                  placeholder="Paste Job Description here..."
                  value={jobDesc}
                  onChange={(e) => setJobDesc(e.target.value)}
                />
                <button
                  className="primary-btn"
                  onClick={handleAnalyze}
                  disabled={loading}>
                  {loading ? "Analyzing..." : "Check / Analyze"}
                </button>

                <div className="history-section">
                  <div className="history-header">
                    <h3 className="section-subtitle">History</h3>
                    {history.length > 0 && (
                      <button
                        className="clear-history-btn"
                        onClick={clearHistory}>
                        Clear All
                      </button>
                    )}
                  </div>
                  <div className="history-list">
                    {history.length === 0 ? (
                      <p className="empty-history">
                        No previous analysis found.
                      </p>
                    ) : (
                      <VirtualScroll
                        items={history}
                        itemHeight={80}
                        containerHeight={300}
                      >
                        {(item, index) => (
                          <div key={item.id} className="history-item">
                            <div
                              className="history-item-content"
                              onClick={() => loadHistoryItem(item)}>
                              <div className="history-timestamp">
                                {item.timestamp}
                              </div>
                              <div className="history-preview">
                                {item.jobDescription
                                  ? item.jobDescription.substring(0, 50) + "..."
                                  : "No description available"}
                              </div>
                            </div>
                            <button
                              className="delete-history-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteHistoryItem(item.id);
                              }}>
                              ×
                            </button>
                          </div>
                        )}
                      </VirtualScroll>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* COLUMN 2: Match Overview & Questions */}
            <section className="col col-center">
              {loading && (
                <div className="card loading-state fade-in">
                  <div className="solid-spinner"></div>
                  <p>Analyzing resume against job description...</p>
                </div>
              )}

              {!loading && !result && (
                <div className="card empty-state fade-in">
                  <h3>Ready for Analysis</h3>
                  <p>
                    Paste a job description and click "Analyze" to see match
                    results.
                  </p>
                </div>
              )}

              {!loading && result && (
                <div className="card result-box fade-in">
                  <h2 className="section-title">Analysis Result</h2>
                  <div className="markdown-content">
                    <ReactMarkdown>{result}</ReactMarkdown>
                  </div>
                </div>
              )}
            </section>

            {/* COLUMN 3: Improved Resume */}
            <section className="col col-right">
              {!loading && missingSkills.length > 0 && !improvedResume && (
                <div className="card improve-action-card fade-in">
                  <h2 className="section-title">Next Steps</h2>
                  <p>
                    Answer the questions to the left to generate customized
                    suggestions.
                  </p>
                  <button
                    className="improve-btn"
                    onClick={handleImproveResume}
                    disabled={loading}>
                    {loading ? "Generating..." : "Generate Improved Resume"}
                  </button>
                </div>
              )}

              {!loading && improvedResume && (
                <div className="card improved-box fade-in flex-col full-height-card">
                  <h2 className="section-title">Improved Resume</h2>
                  
                  {/* Score Comparison */}
                  {(originalMatchScore !== null || improvedMatchScore !== null) && (
                    <div className="score-comparison" style={{marginBottom: '20px', padding: '16px', backgroundColor: '#f0fdf4', borderRadius: '8px', border: '1px solid #bbf7d0'}}>
                      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px'}}>
                        <span style={{fontWeight: '600', color: '#166534'}}>Score:</span>
                        {improvedMatchScore !== null && originalMatchScore !== null && (
                          <span style={{fontWeight: '700', color: improvedMatchScore > originalMatchScore ? '#16a34a' : '#dc2626'}}>
                            +{improvedMatchScore - originalMatchScore}%
                          </span>
                        )}
                      </div>
                      <div style={{display: 'flex', gap: '20px'}}>
                        {originalMatchScore !== null && (
                          <div style={{flex: 1, textAlign: 'center', padding: '8px', backgroundColor: '#ffffff', borderRadius: '6px', border: '1px solid #e5e7eb'}}>
                            <div style={{fontSize: '0.8rem', color: '#6b7280', marginBottom: '4px'}}>Original</div>
                            <div style={{fontSize: '1.5rem', fontWeight: '700', color: '#374151'}}>{originalMatchScore}%</div>
                          </div>
                        )}
                        {improvedMatchScore !== null && (
                          <div style={{flex: 1, textAlign: 'center', padding: '8px', backgroundColor: '#ffffff', borderRadius: '6px', border: '1px solid #e5e7eb'}}>
                            <div style={{fontSize: '0.8rem', color: '#6b7280', marginBottom: '4px'}}>Improved</div>
                            <div style={{fontSize: '1.5rem', fontWeight: '700', color: '#059669'}}>{improvedMatchScore}%</div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  
                  <div className="markdown-content flex-grow">
                    <ReactMarkdown>{improvedResume}</ReactMarkdown>
                  </div>
                  <button
                    className="save-improved-btn primary-btn"
                    onClick={saveImprovedResume}>
                    Save Improved Resume
                  </button>
                  <button
                    className="view-saved-btn secondary-btn"
                    onClick={() => setShowSavedResumesModal(true)}>
                    View Saved Resumes ({savedResumes.length})
                  </button>
                </div>
              )}

              {!loading && !improvedResume && missingSkills.length === 0 && (
                <div className="card empty-state fade-in">
                  <h3>Improved Resume</h3>
                  <p>Results will appear here.</p>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Questions Modal - Enhanced */}
      {showQuestionsModal && missingSkills.length > 0 && (
        <div
          className="modal-overlay"
          onClick={() => setShowQuestionsModal(false)}>
          <div
            className="modal-content questions-modal"
            onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Answer These Questions</h2>
              <button
                className="modal-close-btn"
                onClick={() => setShowQuestionsModal(false)}>
                ×
              </button>
            </div>

            <div className="progress-indicator">
              <span>
                Question {currentQuestionIndex + 1} of {missingSkills.length}
              </span>
              <div className="progress-dots">
                {missingSkills.map((_, index) => (
                  <div
                    key={index}
                    className={`progress-dot ${
                      index === currentQuestionIndex
                        ? "active"
                        : index < currentQuestionIndex
                          ? "completed"
                          : ""
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="question-card">
              {!showSkillLevel ? (
                <>
                  <div className="question-text">
                    Do you know <b>{missingSkills[currentQuestionIndex]}</b>?
                  </div>

                  <div className="question-buttons">
                    <button
                      className="question-btn yes-btn"
                      onClick={() =>
                        handleAnswer(missingSkills[currentQuestionIndex], true)
                      }>
                      Yes
                    </button>
                    <button
                      className="question-btn no-btn"
                      onClick={() =>
                        handleAnswer(missingSkills[currentQuestionIndex], false)
                      }>
                      No
                    </button>
                  </div>
                </>
              ) : (
                <div className="skill-level-container">
                  <div className="skill-level-question">
                    What is your skill level in{" "}
                    <b>{missingSkills[currentQuestionIndex]}</b>?
                  </div>

                  <div className="skill-level-buttons">
                    <button
                      className={`skill-level-btn ${
                        selectedSkillLevel === "Beginner" ? "selected" : ""
                      }`}
                      onClick={() =>
                        handleSkillLevelSelect(
                          missingSkills[currentQuestionIndex],
                          "Beginner",
                        )
                      }>
                      Beginner
                    </button>
                    <button
                      className={`skill-level-btn ${
                        selectedSkillLevel === "Intermediate" ? "selected" : ""
                      }`}
                      onClick={() =>
                        handleSkillLevelSelect(
                          missingSkills[currentQuestionIndex],
                          "Intermediate",
                        )
                      }>
                      Intermediate
                    </button>
                    <button
                      className={`skill-level-btn ${
                        selectedSkillLevel === "Pro" ? "selected" : ""
                      }`}
                      onClick={() =>
                        handleSkillLevelSelect(
                          missingSkills[currentQuestionIndex],
                          "Pro",
                        )
                      }>
                      Pro
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                className="secondary-btn"
                onClick={() => {
                  setShowQuestionsModal(false);
                  saveToHistory("", null, answers);
                  handleImproveResume();
                }}>
                Skip & Generate Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Resumes Modal */}
      {showSavedResumesModal && (
        <div
          className="modal-overlay"
          onClick={() => setShowSavedResumesModal(false)}>
          <div
            className="modal-content saved-resumes-modal"
            onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Saved Resumes</h2>
              <button
                className="modal-close-btn"
                onClick={() => setShowSavedResumesModal(false)}>
                ×
              </button>
            </div>

            <div className="saved-resumes-list">
              {savedResumes.length === 0 ? (
                <div className="empty-state">
                  <p>No saved resumes yet.</p>
                </div>
              ) : (
                savedResumes.map((resume) => (
                  <div key={resume.id} className="saved-resume-item">
                    <div className="saved-resume-header">
                      <span className="saved-resume-timestamp">
                        {resume.timestamp}
                      </span>
                      <div className="saved-resume-actions">
                        <button
                          className="action-btn"
                          onClick={() =>
                            navigator.clipboard.writeText(resume.content)
                          }>
                          Copy
                        </button>
                        <button
                          className="action-btn"
                          onClick={() =>
                            downloadResume(
                              resume.content,
                              `resume_${resume.id}.txt`,
                            )
                          }>
                          Download
                        </button>
                        <button
                          className="action-btn delete-btn"
                          onClick={() => deleteSavedResume(resume.id)}>
                          Delete
                        </button>
                      </div>
                    </div>
                    <div className="saved-resume-content">
                      <ReactMarkdown>{resume.content}</ReactMarkdown>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

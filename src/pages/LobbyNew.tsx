import { useMemo, useRef, useState, useEffect, type ReactNode, type MouseEvent as ReactMouseEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  motion,
  AnimatePresence,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';
import { Loader2, Zap, ArrowLeft, BookOpen, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMatchmaking } from '@/hooks/useMatchmaking';
import { toast } from 'sonner';
import { StudyPatternBackground } from '@/components/StudyPatternBackground';
import { useMatchmakingPrefs } from '@/store/useMatchmakingPrefs';
import { BrandMark } from '@/components/BrandMark';
import { playMatchStartSound } from '@/utils/matchSounds';
import { PREMIUM_EASE, SOFT_SPRING, blurCrossfade, tapPress } from '@/lib/motion';

type Subject = 'physics' | 'math' | 'chemistry';
type Grade = 'A1' | 'A2' | 'M1' | 'S1' | 'Both';

/** Glass card with spring entrance/hover and a cursor-following light sheen. */
function SheenCard({
  onClick,
  accent,
  delay,
  ariaLabel,
  children,
}: {
  onClick: () => void;
  accent: string;
  delay: number;
  ariaLabel?: string;
  children: ReactNode;
}) {
  const prefersReducedMotion = useReducedMotion();
  const sheenX = useMotionValue(50);
  const sheenY = useMotionValue(30);
  const sheenOpacity = useMotionValue(0);
  const springSheenOpacity = useSpring(sheenOpacity, { stiffness: 180, damping: 26 });
  const sheenBackground = useMotionTemplate`radial-gradient(380px 260px at ${sheenX}% ${sheenY}%, rgba(255,255,255,0.10) 0%, transparent 65%)`;

  const handleMouseMove = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    sheenX.set(((e.clientX - rect.left) / rect.width) * 100);
    sheenY.set(((e.clientY - rect.top) / rect.height) * 100);
    sheenOpacity.set(1);
  };

  return (
    <motion.button
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => sheenOpacity.set(0)}
      className="relative p-7 rounded-2xl text-white overflow-hidden text-left"
      style={{
        background: 'rgba(15, 23, 42, 0.62)',
        border: '1px solid rgba(255, 255, 255, 0.14)',
        backdropFilter: 'blur(18px)',
        boxShadow: '0 14px 44px rgba(0,0,0,0.45)',
      }}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...SOFT_SPRING, delay }}
      whileHover={prefersReducedMotion ? undefined : { y: -3, scale: 1.02, transition: SOFT_SPRING }}
      whileTap={prefersReducedMotion ? undefined : tapPress}
      aria-label={ariaLabel}
    >
      <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl" style={{ background: accent }} />
      <div className="relative z-10">{children}</div>
      <motion.div
        className="absolute inset-0 pointer-events-none"
        style={{ background: sheenBackground, opacity: springSheenOpacity }}
        aria-hidden="true"
      />
    </motion.button>
  );
}

const subjects = [
  { id: 'physics' as Subject, name: 'Physics', icon: '⚛️', color: '#3b82f6', glow: 'rgba(59, 130, 246, 0.5)' },
  { id: 'math' as Subject, name: 'Mathematics', icon: '📐', color: '#60a5fa', glow: 'rgba(96, 165, 250, 0.5)' },
  { id: 'chemistry' as Subject, name: 'Chemistry', icon: '🧪', color: '#4a9eff', glow: 'rgba(74, 158, 255, 0.5)' },
];

const grades = [
  { id: 'A1' as Grade, name: 'AS Level (A1)', description: 'AS Level Only' },
  { id: 'A2' as Grade, name: 'A2 Level', description: 'A2 Level Only' },
  { id: 'Both' as Grade, name: 'AS + A2', description: 'Both Levels' },
];

// Maths: A1 is Pure 1, A2 is Pure 3; Mechanics and Statistics are their own categories.
const mathGrades = [
  { id: 'A1' as Grade, name: 'AS Level (A1)', description: 'Pure Mathematics 1 (P1)' },
  { id: 'A2' as Grade, name: 'A2 Level', description: 'Pure Mathematics 3 (P3)' },
  { id: 'M1' as Grade, name: 'Mechanics', description: 'Mechanics 1 (M1)' },
  { id: 'S1' as Grade, name: 'Statistics', description: 'Probability & Statistics 1 (S1)' },
];

const gradesFor = (subject: Subject | null) => (subject === 'math' ? mathGrades : grades);

export default function LobbyNew() {
  const navigate = useNavigate();
  const searchPulseReduced = useReducedMotion();
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState<'subject' | 'grade' | 'ready'>('subject');
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [selectedGrade, setSelectedGrade] = useState<Grade | null>(null);
  const [queueTime, setQueueTime] = useState(0);
  const [isButtonLoading, setIsButtonLoading] = useState(false);
  const [isBotButtonLoading, setIsBotButtonLoading] = useState(false);
  const matchmaking = useMatchmaking() as any;
  const status = matchmaking.status;
  const { startMatchmaking, startBotMatch, leaveQueue, match } = matchmaking;
  const autostart = useMemo(() => searchParams.get('autostart') === '1', [searchParams]);
  const forcedStep = useMemo(() => {
    const s = searchParams.get('step');
    if (s === 'subject' || s === 'grade' || s === 'ready') return s as 'subject' | 'grade' | 'ready';
    return null;
  }, [searchParams]);
  const isChangeFlow = useMemo(() => searchParams.get('step') !== null, [searchParams]);
  const autostartedRef = useRef(false);
  const appliedForcedStepRef = useRef<'subject' | 'grade' | 'ready' | null>(null);

  const {
    subject: prefSubject,
    level: prefLevel,
    setSubject: setPrefSubject,
    setLevel: setPrefLevel,
  } = useMatchmakingPrefs();

  // Hydrate selection from persisted prefs
  useEffect(() => {
    if (prefSubject) setSelectedSubject(prefSubject);
    if (prefLevel) setSelectedGrade(prefLevel);

    // Allow callers (e.g. Home “CHANGE”) to force opening the selection steps
    // instead of landing on the “READY TO BATTLE” screen.
    if (forcedStep && appliedForcedStepRef.current !== forcedStep) {
      appliedForcedStepRef.current = forcedStep;
      setStep(forcedStep);
      return;
    }

    if (prefSubject && prefLevel) {
      setStep('ready');
    } else if (prefSubject && !prefLevel) {
      setStep('grade');
    }
  }, [prefSubject, prefLevel, forcedStep]);

  // Reset forced-step application when the query param is removed (e.g. programmatic nav).
  useEffect(() => {
    if (!forcedStep) appliedForcedStepRef.current = null;
  }, [forcedStep]);

  // Auto-start matchmaking when navigated from Home with autostart=1
  useEffect(() => {
    if (!autostart) return;
    if (autostartedRef.current) return;
    if (!prefSubject || !prefLevel) return;
    if (status === 'searching') return;

    autostartedRef.current = true;
    setSelectedSubject(prefSubject);
    setSelectedGrade(prefLevel);
    setStep('ready');
    setIsButtonLoading(true);

    let subject = prefSubject as string;
    let level = prefLevel as string;
    if (subject === 'maths') subject = 'math';
    if (level === 'Both') level = 'A2';

    startMatchmaking(subject, level).catch((error) => {
      console.error('[LobbyNew] Autostart matchmaking error:', error);
      setIsButtonLoading(false);
    });
  }, [autostart, prefSubject, prefLevel, status, startMatchmaking]);

  // Reset button loading state when status changes
  useEffect(() => {
    if (status === 'searching') {
      setIsButtonLoading(false); // Status hook will handle the searching state
      setIsBotButtonLoading(false);
    } else if (status === 'idle' || status === 'matched') {
      setIsButtonLoading(false);
      setIsBotButtonLoading(false);
    }
  }, [status]);

  // Update queue time when searching
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (status === 'searching') {
      setQueueTime(0);
      interval = setInterval(() => {
        setQueueTime((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [status]);

  const handleSubjectSelect = (subject: Subject) => {
    setSelectedSubject(subject);
    setPrefSubject(subject);
    setSelectedGrade(null);
    setPrefLevel(null);
    setStep('grade');
  };

  const handleGradeSelect = (grade: Grade) => {
    setSelectedGrade(grade);
    setPrefLevel(grade);

    // If we came from Home "CHANGE", return to the lobby immediately after selection.
    if (isChangeFlow) {
      navigate('/', { replace: true });
      return;
    }

    setStep('ready');
  };

  const handleStartQueue = async () => {
    if (!selectedSubject || !selectedGrade || status === 'searching' || isButtonLoading || isBotButtonLoading) return;
    
    playMatchStartSound();

    // Immediately show loading state for instant feedback
    setIsButtonLoading(true);
    
    // Normalize values as safety net (authoritative normalization is in matchmake-simple)
    let subject = selectedSubject;
    let level = selectedGrade;
    
    // Normalize subject: 'maths' → 'math'
    if ((subject as any) === 'maths') subject = 'math' as any;
    
    // Normalize level: ensure uppercase 'A1' or 'A2'
    if (level === 'Both') level = 'A2';
    if (level.toLowerCase() === 'a1') level = 'A1';
    if (level.toLowerCase() === 'a2') level = 'A2';
    
    // Fire async operation without blocking
    startMatchmaking(subject, level).catch((error) => {
      console.error('[LobbyNew] Matchmaking error:', error);
      setIsButtonLoading(false);
    });
  };

  const handleStartBotMatch = () => {
    if (!selectedSubject || !selectedGrade || status === 'searching' || isButtonLoading || isBotButtonLoading) return;

    playMatchStartSound();

    let subject: string = selectedSubject;
    let level: string = selectedGrade;

    if (subject === 'maths') subject = 'math';
    if (level === 'Both') level = 'A2';
    if (level.toLowerCase() === 'a1') level = 'A1';
    if (level.toLowerCase() === 'a2') level = 'A2';

    navigate('/campaign', { state: { subject, level } });
  };

  const handleLeaveQueue = async () => {
    await leaveQueue();
    setStep('ready');
    setQueueTime(0);
  };

  const handleBack = () => {
    if (status === 'searching') {
      handleLeaveQueue();
    }
    if (step === 'grade') {
      setStep('subject');
      setSelectedGrade(null);
    } else if (step === 'ready') {
      setStep('grade');
    } else {
      navigate('/');
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden text-white font-sans">
      <StudyPatternBackground />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(900px 650px at 50% 50%, rgba(0,0,0,0) 0%, rgba(0,0,0,0.35) 70%, rgba(0,0,0,0.75) 100%)',
        }}
      />
      
      <div className="absolute top-4 left-4 z-20 flex flex-col sm:flex-row items-start sm:items-center gap-3">
        <BrandMark />
        <motion.button
          onClick={handleBack}
          className="gap-2 px-4 py-2 font-semibold bg-white/5 backdrop-blur-xl border border-white/15 text-white hover:bg-white/10 transition-all rounded-xl"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </motion.button>
      </div>

      <div className="relative z-10 min-h-screen flex items-center justify-center px-4 sm:px-6 lg:px-8 py-20">
        <div className="w-full max-w-6xl">
          <AnimatePresence mode="wait">
            {step === 'subject' && (
              <motion.div key="subject" {...blurCrossfade}>
                <div className="text-center mb-12">
                  <motion.div
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                    className="mb-8"
                  >
                    <div className="relative inline-block">
                      <BookOpen className="w-16 h-16 mx-auto text-cyan-300" />
                    </div>
                  </motion.div>
                  <motion.h1 
                    className="text-4xl md:text-5xl font-bold mb-3 text-white"
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                  >
                    CHOOSE YOUR SUBJECT
                  </motion.h1>
                  <motion.p 
                    className="text-lg text-white/70"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.4 }}
                  >
                    Select the subject you want to battle in
                  </motion.p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {subjects.map((subject, index) => (
                    <SheenCard
                      key={subject.id}
                      onClick={() => handleSubjectSelect(subject.id)}
                      accent={subject.glow}
                      delay={0.06 * index}
                      ariaLabel={`Choose ${subject.name}`}
                    >
                      <div className="text-5xl mb-3">
                        {subject.icon}
                      </div>
                      <h2 className="text-xl font-semibold">{subject.name}</h2>
                    </SheenCard>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 'grade' && (
              <motion.div key="grade" {...blurCrossfade}>
                <div className="text-center mb-12">
                  <motion.div
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                    className="mb-8"
                  >
                    <div className="relative inline-block">
                      <GraduationCap className="w-16 h-16 mx-auto text-cyan-300" />
                    </div>
                  </motion.div>
                  <motion.h1 
                    className="text-4xl md:text-5xl font-bold mb-3 text-white"
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                  >
                    CHOOSE YOUR LEVEL
                  </motion.h1>
                  <motion.p 
                    className="text-lg text-white/70"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.4 }}
                  >
                    Select your difficulty level
                  </motion.p>
                </div>

                <div className={`grid grid-cols-1 ${selectedSubject === 'math' ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-6`}>
                  {gradesFor(selectedSubject).map((grade, index) => (
                    <SheenCard
                      key={grade.id}
                      onClick={() => handleGradeSelect(grade.id)}
                      accent="rgba(34, 211, 238, 0.5)"
                      delay={0.06 * index}
                      ariaLabel={`Choose ${grade.name}`}
                    >
                      <h2 className="text-xl font-semibold mb-2">{grade.name}</h2>
                      <p className="text-white/65">{grade.description}</p>
                    </SheenCard>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 'ready' && status !== 'searching' && (
              <motion.div
                key="ready"
                {...blurCrossfade}
                className="flex items-center justify-center"
              >
                <div
                  className="relative rounded-lg p-12 text-center max-w-2xl w-full border-2 border-slate-600"
                  style={{
                    background: 'linear-gradient(135deg, rgba(30, 58, 95, 0.9), rgba(15, 23, 42, 0.9))',
                    backdropFilter: 'blur(20px)',
                    boxShadow: '0 20px 60px rgba(0,0,0,0.6), inset 0 0 50px rgba(59, 130, 246, 0.1)',
                  }}
                >
                  {/* Corner decorations */}
                  <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-blue-400" />
                  <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-blue-400" />
                  <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-blue-400" />
                  <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-blue-400" />
                  
                  {/* Animated border glow */}
                  <motion.div
                    className="pointer-events-none absolute inset-0 rounded-lg border-2 border-blue-400"
                    animate={{
                      opacity: [0.3, 0.6, 0.3],
                    }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                  
                  <motion.div
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                    className="mb-8"
                  >
                    <div className="relative inline-block">
                      <Zap className="w-20 h-20 mx-auto text-blue-400 drop-shadow-[0_0_20px_rgba(96,165,250,0.8)]" />
                      <motion.div
                        className="absolute inset-0 bg-blue-400 rounded-full blur-2xl opacity-50"
                        animate={{ scale: [1, 1.3, 1], opacity: [0.5, 0.2, 0.5] }}
                        transition={{ duration: 2, repeat: Infinity }}
                      />
                    </div>
                  </motion.div>

                  <motion.h1 
                    className="text-5xl md:text-6xl font-bold mb-8 text-white font-mono uppercase tracking-wider drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]"
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                  >
                    READY TO BATTLE!
                  </motion.h1>

                  <div className="flex flex-wrap gap-3 justify-center mb-8">
                    {selectedSubject && (
                      <motion.div 
                        className="px-6 py-3 rounded-lg text-lg font-bold bg-slate-700/80 border-2 border-blue-400 text-white font-mono uppercase tracking-wider"
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.4 }}
                        style={{
                          boxShadow: '0 0 20px rgba(59, 130, 246, 0.5)',
                        }}
                      >
                        {subjects.find(s => s.id === selectedSubject)?.icon} {subjects.find(s => s.id === selectedSubject)?.name}
                      </motion.div>
                    )}

                    {selectedGrade && (
                      <motion.div 
                        className="px-6 py-3 rounded-lg text-lg font-bold bg-slate-700/80 border-2 border-blue-400 text-white font-mono uppercase tracking-wider"
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.5 }}
                        style={{
                          boxShadow: '0 0 20px rgba(59, 130, 246, 0.5)',
                        }}
                      >
                        {[...gradesFor(selectedSubject), ...grades].find(g => g.id === selectedGrade)?.name}
                      </motion.div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                    <motion.button
                      onClick={handleStartQueue}
                      disabled={(status as any) === 'searching' || (status as any) === 'queuing' || isButtonLoading || isBotButtonLoading}
                      className="relative px-12 py-6 rounded-lg font-bold text-2xl uppercase tracking-wider transition-all duration-200 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed bg-gradient-to-br from-blue-600 to-blue-500 text-white font-mono border-2 border-blue-400 overflow-hidden"
                      style={{
                        boxShadow: '0 0 40px rgba(59, 130, 246, 0.6), inset 0 0 20px rgba(0,0,0,0.2)',
                      }}
                      whileHover={!((status as any) === 'searching' || (status as any) === 'queuing') && !isButtonLoading && !isBotButtonLoading ? { 
                        scale: 1.05,
                        boxShadow: '0 0 60px rgba(59, 130, 246, 0.9), 0 0 100px rgba(59, 130, 246, 0.5), inset 0 0 20px rgba(0,0,0,0.2)',
                      } : {}}
                      whileTap={!((status as any) === 'searching' || (status as any) === 'queuing') && !isButtonLoading && !isBotButtonLoading ? { 
                        scale: 0.95,
                      } : {}}
                      animate={{
                        boxShadow: !((status as any) === 'searching' || (status as any) === 'queuing') && !isButtonLoading && !isBotButtonLoading ? [
                          '0 0 40px rgba(59, 130, 246, 0.6), inset 0 0 20px rgba(0,0,0,0.2)',
                          '0 0 60px rgba(59, 130, 246, 0.9), 0 0 100px rgba(59, 130, 246, 0.5), inset 0 0 20px rgba(0,0,0,0.2)',
                          '0 0 40px rgba(59, 130, 246, 0.6), inset 0 0 20px rgba(0,0,0,0.2)',
                        ] : '0 0 40px rgba(59, 130, 246, 0.6), inset 0 0 20px rgba(0,0,0,0.2)',
                      }}
                      transition={{
                        duration: 1.5,
                        repeat: !((status as any) === 'searching' || (status as any) === 'queuing') && !isButtonLoading && !isBotButtonLoading ? Infinity : 0,
                        ease: 'easeInOut',
                      }}
                    >
                      <motion.div
                        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                        animate={{
                          x: ['-100%', '100%'],
                        }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          ease: 'linear',
                        }}
                      />
                      
                      <span className="relative z-10 flex items-center justify-center">
                        {isButtonLoading || (status as any) === 'searching' || (status as any) === 'queuing' ? (
                          <>
                            <Loader2 className="w-6 h-6 inline mr-2 animate-spin" />
                            <motion.span
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.2 }}
                            >
                              STARTING...
                            </motion.span>
                          </>
                        ) : (
                          <>
                            <motion.div
                              animate={{
                                rotate: [0, 15, -15, 0],
                              }}
                              transition={{
                                duration: 0.6,
                                repeat: Infinity,
                                repeatDelay: 1,
                              }}
                            >
                              <Zap className="w-6 h-6 inline mr-2 drop-shadow-[0_0_10px_rgba(255,255,255,0.8)]" />
                            </motion.div>
                            <span className="drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]">START BATTLE</span>
                          </>
                        )}
                      </span>
                      
                      {!isButtonLoading && !isBotButtonLoading && !((status as any) === 'searching' || (status as any) === 'queuing') && (
                        <motion.div
                          className="absolute inset-0 rounded-lg border-2 border-blue-300"
                          animate={{
                            scale: [1, 1.15, 1],
                            opacity: [0.8, 0, 0.8],
                          }}
                          transition={{
                            duration: 2,
                            repeat: Infinity,
                            ease: 'easeInOut',
                          }}
                        />
                      )}
                    </motion.button>

                    <motion.button
                      onClick={handleStartBotMatch}
                      disabled={(status as any) === 'searching' || (status as any) === 'queuing' || isButtonLoading || isBotButtonLoading}
                      className="relative px-10 py-5 rounded-lg font-bold text-xl uppercase tracking-wider transition-all duration-200 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed bg-gradient-to-br from-slate-700 to-slate-600 text-white font-mono border-2 border-slate-500"
                      style={{
                        boxShadow: '0 0 30px rgba(148, 163, 184, 0.4), inset 0 0 18px rgba(0,0,0,0.25)',
                      }}
                      whileHover={!((status as any) === 'searching' || (status as any) === 'queuing') && !isButtonLoading && !isBotButtonLoading ? { 
                        scale: 1.03,
                        boxShadow: '0 0 45px rgba(148, 163, 184, 0.6), 0 0 80px rgba(148, 163, 184, 0.3), inset 0 0 18px rgba(0,0,0,0.25)',
                      } : {}}
                      whileTap={!((status as any) === 'searching' || (status as any) === 'queuing') && !isButtonLoading && !isBotButtonLoading ? { 
                        scale: 0.96,
                      } : {}}
                    >
                      <span className="relative z-10 flex items-center justify-center">
                        {isBotButtonLoading ? (
                          <>
                            <Loader2 className="w-5 h-5 inline mr-2 animate-spin" />
                            <motion.span
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.2 }}
                            >
                              BOT STARTING...
                            </motion.span>
                          </>
                        ) : (
                          <>
                            <span className="drop-shadow-[0_0_10px_rgba(255,255,255,0.3)]">CAMPAIGN</span>
                          </>
                        )}
                      </span>
                    </motion.button>
                  </div>

                  <motion.p 
                    className="text-sm mt-6 text-slate-400 font-mono"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.6 }}
                  >
                    Start an online battle or jump into Campaign for a ranked topic run.
                  </motion.p>
                </div>
              </motion.div>
            )}

            {status === 'searching' && (
              <motion.div
                key="queued"
                {...blurCrossfade}
                className="flex items-center justify-center"
              >
                <div
                  className="relative rounded-lg p-12 text-center max-w-2xl w-full border-2 border-slate-600"
                  style={{
                    background: 'linear-gradient(135deg, rgba(30, 58, 95, 0.9), rgba(15, 23, 42, 0.9))',
                    backdropFilter: 'blur(20px)',
                    boxShadow: '0 20px 60px rgba(0,0,0,0.6), inset 0 0 50px rgba(59, 130, 246, 0.1)',
                  }}
                >
                  {/* Corner decorations */}
                  <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-blue-400" />
                  <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-blue-400" />
                  <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-blue-400" />
                  <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-blue-400" />
                  
                  {/* Animated border glow */}
                  <motion.div
                    className="pointer-events-none absolute inset-0 rounded-lg border-2 border-blue-400"
                    animate={{
                      opacity: [0.3, 0.6, 0.3],
                    }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                  
                  <motion.h1 
                    className="text-4xl md:text-5xl font-bold mb-8 text-white font-mono uppercase tracking-wider drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]"
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    FINDING OPPONENT...
                  </motion.h1>

                  {/* Concentric radar pulse */}
                  <div className="relative mx-auto mb-8 h-24 w-24 flex items-center justify-center">
                    <span className="h-4 w-4 rounded-full bg-blue-400 shadow-[0_0_24px_rgba(96,165,250,0.9)]" />
                    {!searchPulseReduced &&
                      [0, 0.7, 1.4].map((delay) => (
                        <motion.span
                          key={delay}
                          className="absolute h-6 w-6 rounded-full border-2 border-blue-400"
                          animate={{ scale: [1, 4], opacity: [0.8, 0] }}
                          transition={{ duration: 2.1, repeat: Infinity, ease: 'easeOut', delay }}
                          aria-hidden="true"
                        />
                      ))}
                  </div>

                  <div className="text-4xl font-bold mb-8 text-white font-mono tabular-nums overflow-hidden">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={queueTime}
                        className="inline-block"
                        initial={searchPulseReduced ? false : { y: 14, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={searchPulseReduced ? undefined : { y: -14, opacity: 0 }}
                        transition={{ duration: 0.25, ease: PREMIUM_EASE }}
                      >
                        {Math.floor(queueTime / 60)}:{(queueTime % 60).toString().padStart(2, '0')}
                      </motion.span>
                    </AnimatePresence>
                  </div>

                  <motion.button
                    onClick={handleLeaveQueue}
                    className="px-8 py-3 rounded-lg font-bold uppercase tracking-wider transition-all duration-300 focus:outline-none bg-slate-700/80 border-2 border-slate-600 text-white font-mono hover:border-blue-400 hover:bg-slate-600/80"
                    style={{
                      boxShadow: '0 0 20px rgba(0,0,0,0.3)',
                    }}
                    whileHover={{ 
                      scale: 1.05,
                      boxShadow: '0 0 30px rgba(59, 130, 246, 0.5)',
                    }}
                    whileTap={{ scale: 0.95 }}
                  >
                    Cancel Search
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}


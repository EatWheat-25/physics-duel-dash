import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/contexts/AuthContext";
import { Starfield } from "@/components/Starfield";

type Subject = {
  id: string;
  name: string;
  levels: string[];
};

const SUBJECTS: Subject[] = [
  { id: "math", name: "Mathematics", levels: ["A1", "A2", "A1+A2"] },
  { id: "physics", name: "Physics", levels: ["A1", "A2", "A1+A2"] },
  { id: "chemistry", name: "Chemistry", levels: ["A1", "A2", "A1+A2"] },
];

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [username, setUsername] = useState("");
  const [age, setAge] = useState("");
  const [selectedSubjects, setSelectedSubjects] = useState<
    { subject: string; level: string }[]
  >([]);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();

  useEffect(() => {
    checkProfile();
  }, []);

  const checkProfile = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      navigate("/auth");
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.onboarding_completed) {
      navigate("/");
    }
  };

  const handleSubjectToggle = (subject: string, level: string) => {
    const exists = selectedSubjects.find(
      (s) => s.subject === subject && s.level === level
    );

    if (exists) {
      setSelectedSubjects(
        selectedSubjects.filter(
          (s) => !(s.subject === subject && s.level === level)
        )
      );
    } else {
      // One level per subject: A1, A2 and A1+A2 are alternatives, not a combination.
      setSelectedSubjects([
        ...selectedSubjects.filter((s) => s.subject !== subject),
        { subject, level },
      ]);
    }
  };

  const handleSubmit = async () => {
    if (step === 1) {
      const name = username.trim();
      if (!name) {
        toast({
          title: "Username required",
          description: "Please enter a username",
          variant: "destructive",
        });
        return;
      }
      if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) {
        toast({
          title: "Pick another username",
          description: "Use 3 to 20 letters, numbers or underscores.",
          variant: "destructive",
        });
        return;
      }
      setStep(2);
    } else if (step === 2) {
      const ageNum = Number(age);
      if (!age || !Number.isInteger(ageNum) || ageNum < 5 || ageNum > 100) {
        toast({
          title: "Check your age",
          description: "Please enter your age as a whole number between 5 and 100.",
          variant: "destructive",
        });
        return;
      }
      setStep(3);
    } else if (step === 3) {
      if (selectedSubjects.length === 0) {
        toast({
          title: "Select subjects",
          description: "Please select at least one subject",
          variant: "destructive",
        });
        return;
      }

      setLoading(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error("Not authenticated");

        const { error } = await supabase.from("profiles").upsert({
          id: user.id,
          username: username.trim(),
          age: parseInt(age),
          subjects: selectedSubjects,
          onboarding_completed: true,
        }, {
          onConflict: "id", ignoreDuplicates: false
        });

        if (error) throw error;

        // Refresh profile to load the saved data
        await refreshProfile();

        toast({
          title: "Welcome!",
          description: "Your profile has been created",
        });
        navigate("/");
      } catch (error: any) {
        const taken = error?.code === "23505" || /duplicate key|unique/i.test(error?.message ?? "");
        if (taken) setStep(1);
        toast({
          title: taken ? "Username taken" : "Error",
          description: taken ? "Someone already has that username. Please choose another." : error.message,
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen relative bg-gradient-to-br from-gray-950 via-gray-900 to-black">
      <Starfield />
      
      {/* Cyber Grid Overlay */}
      <div className="cyber-grid" />
      
      {/* Floating Particles */}
      <div className="particles" />
      
      {/* Gradient Overlay */}
      <div className="fixed inset-0 pointer-events-none z-0 bg-gradient-to-b from-transparent via-transparent to-background/20" />
      
      <div className="min-h-screen flex items-center justify-center p-4 relative z-10">
        <div className="w-full max-w-lg p-8 space-y-6 bg-card/80 backdrop-blur-sm rounded-xl border border-game-border shadow-lg">
          <div className="space-y-2">
            <div className="flex gap-2 mb-4">
              {[1, 2, 3].map((s) => (
                <div
                  key={s}
                  className={`h-2 flex-1 rounded-full ${
                    s <= step ? "bg-primary" : "bg-muted"
                  }`}
                />
              ))}
            </div>
            <h2 className="text-2xl font-bold text-foreground">
              {step === 1 && "Choose your username"}
              {step === 2 && "How old are you?"}
              {step === 3 && "Select your subjects"}
            </h2>
            <p className="text-muted-foreground">
              {step === 1 && "Pick a unique username for your profile"}
              {step === 2 && "Let us know your age"}
              {step === 3 && "Choose the subjects you want to study"}
            </p>
          </div>

          <div className="space-y-4">
            {step === 1 && (
              <div className="space-y-2">
                <Label htmlFor="username" className="text-foreground">Username</Label>
                <Input
                  id="username"
                  placeholder="Enter username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSubmit();
                  }}
                  maxLength={20}
                  className="bg-background/50 border-game-border text-foreground"
                />
              </div>
            )}

            {step === 2 && (
              <div className="space-y-2">
                <Label htmlFor="age" className="text-foreground">Age</Label>
                <Input
                  id="age"
                  type="number"
                  placeholder="Enter your age"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  min="5"
                  max="100"
                  step="1"
                  className="bg-background/50 border-game-border text-foreground"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSubmit();
                  }}
                />
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                {SUBJECTS.map((subject) => (
                  <div key={subject.id} className="space-y-3 p-4 border border-game-border rounded-lg bg-background/30">
                    <h3 className="font-semibold text-foreground">{subject.name}</h3>
                    <div className="space-y-2">
                      {subject.levels.map((level) => (
                        <div key={level} className="flex items-center space-x-2">
                          <Checkbox
                            id={`${subject.id}-${level}`}
                            checked={selectedSubjects.some(
                              (s) => s.subject === subject.id && s.level === level
                            )}
                            onCheckedChange={() =>
                              handleSubjectToggle(subject.id, level)
                            }
                          />
                          <Label
                            htmlFor={`${subject.id}-${level}`}
                            className="cursor-pointer text-foreground"
                          >
                            {level}
                          </Label>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-3">
            {step > 1 && (
              <Button
                variant="outline"
                onClick={() => setStep(step - 1)}
                className="flex-1"
              >
                Back
              </Button>
            )}
            <Button
              onClick={handleSubmit}
              disabled={loading}
              className="flex-1"
            >
              {loading ? "Loading..." : step === 3 ? "Complete" : "Next"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

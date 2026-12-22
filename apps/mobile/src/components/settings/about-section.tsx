import { Bug, GitPullRequest, Github, Globe, ShieldCheck, Star } from "lucide-react-native";
import React from "react";
import { Linking, Text, View } from "react-native";
import { SettingsRow, SettingsSection } from "@/components/settings/settings-rows";
import { fonts, obsidian, spacing, typography } from "@/theme";

const REPO_URL = "https://github.com/Avilash2001/octane";

/**
 * The About links, in order. Each opens in the phone's browser: no in-app web
 * view and no tracking. Google Play wants the privacy policy linked inside the
 * app, so that row has to stay. There is deliberately no tip or donation link:
 * Google Play's Payments policy forbids in-app links to payment methods other
 * than Play Billing.
 */
const ABOUT_LINKS = [
  { id: "star", label: "Star Octane on GitHub", url: REPO_URL, Icon: Star },
  { id: "follow", label: "Follow on GitHub", url: "https://github.com/Avilash2001", Icon: Github },
  { id: "website", label: "avilash.org", url: "https://avilash.org", Icon: Globe },
  {
    id: "report",
    label: "Report a bug or share an idea",
    url: `${REPO_URL}/issues/new/choose`,
    Icon: Bug,
  },
  {
    id: "contribute",
    label: "Contribute",
    detail: "Octane is open source. Pull requests are welcome.",
    url: REPO_URL,
    Icon: GitPullRequest,
  },
  {
    id: "privacy",
    label: "Privacy policy",
    url: "https://octane.avilash.org/privacy",
    Icon: ShieldCheck,
  },
] as const;

/**
 * Settings' About section: who makes Octane and how to get involved. When the
 * phone can't open a link, the link is shown below the rows so it can be
 * copied instead.
 */
export function AboutSection() {
  const [unopenedUrl, setUnopenedUrl] = React.useState<string | null>(null);

  const open = async (url: string) => {
    try {
      await Linking.openURL(url);
      setUnopenedUrl(null);
    } catch {
      setUnopenedUrl(url);
    }
  };

  return (
    <View>
      <SettingsSection title="About">
        {ABOUT_LINKS.map((link) => {
          const { Icon } = link;
          const detail = "detail" in link ? link.detail : undefined;
          return (
            <SettingsRow
              key={link.id}
              testID={`settings-about-${link.id}`}
              label={link.label}
              detail={detail}
              detailLines={2}
              accessibilityLabel={`${link.label}${detail ? `. ${detail}` : ""}. Opens in your browser`}
              leading={<Icon size={16} color={obsidian.champagne} strokeWidth={2.2} />}
              onPress={() => void open(link.url)}
            />
          );
        })}
      </SettingsSection>
      {unopenedUrl ? (
        <View
          testID="settings-about-fallback"
          accessibilityRole="alert"
          style={{ gap: 2, paddingTop: spacing.sm }}
        >
          <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>
            {"Couldn't open your browser. Copy this link instead:"}
          </Text>
          <Text
            selectable
            style={{ fontFamily: fonts.mono, fontSize: 13, color: obsidian.ivory }}
          >
            {unopenedUrl}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function glyph(text) {
  return function AsciiGlyph({ className = '' }) {
    return <span className={`mv-glyph ${className}`} aria-hidden="true">{text}</span>;
  };
}

export const AlertCircle = glyph('!');
export const AlertTriangle = glyph('!');
export const ArrowLeft = glyph('<-');
export const ArrowRight = glyph('->');
export const Bell = glyph('!');
export const BookMarked = glyph('[#]');
export const Bookmark = glyph('#');
export const BookOpen = glyph('[]');
export const BookPlus = glyph('[+]');
export const Check = glyph('x');
export const CheckCheck = glyph('xx');
export const CheckCircle2 = glyph('x');
export const ChevronDown = glyph('v');
export const Compass = glyph('>');
export const ExternalLink = glyph('^>');
export const Eye = glyph('o');
export const History = glyph('<~');
export const Home = glyph('/~');
export const Info = glyph('i');
export const Layers = glyph('===');
export const Library = glyph('|||');
export const ListPlus = glyph('+=');
export const Loader2 = glyph('...');
export const LogOut = glyph(']>');
export const Menu = glyph('===');
export const MessageSquare = glyph('>');
export const MessagesSquare = glyph('>>');
export const Moon = glyph('(-');
export const Palette = glyph('.*');
export const PauseCircle = glyph('||');
export const Pencil = glyph('/_');
export const Search = glyph('o/');
export const Shield = glyph('#');
export const Sparkles = glyph('+');
export const Star = glyph('*');
export const Sun = glyph('*');
export const ThumbsUp = glyph('+1');
export const Type = glyph('Aa');
export const UserPlus = glyph('@+');
export const UserRound = glyph('@');
export const X = glyph('x');

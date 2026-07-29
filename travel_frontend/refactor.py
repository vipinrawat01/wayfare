import os
import re

def refactor_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Replacements for Tailwind classes
    content = content.replace('ai-button-primary', '')
    content = content.replace('ai-button-secondary', '')
    content = content.replace('text-ai-primary', 'text-primary')
    content = content.replace('bg-ai-primary', 'bg-primary')
    content = content.replace('text-ai-secondary', 'text-primary')
    content = content.replace('text-ai-tertiary', 'text-primary')
    content = content.replace('text-ai-success', 'text-emerald-600')
    content = content.replace('text-foreground-muted', 'text-muted-foreground')
    content = content.replace('text-foreground-secondary', 'text-muted-foreground')
    content = content.replace('ai-glow', 'shadow-md')
    content = content.replace('glass-card-secondary', 'glass-card')
    
    # Add imports if Card is going to be used and not imported
    if 'glass-card' in content:
        if 'import { Card' not in content:
            # Find the line with import { Button } or import React
            lines = content.split('\n')
            import_idx = 0
            for i, line in enumerate(lines):
                if line.startswith('import ') and 'lucide-react' in line:
                    import_idx = i
            
            lines.insert(import_idx + 1, "import { Card, CardContent } from '@/components/ui/card';")
            if 'Badge' not in content and 'bg-green' in content:
                lines.insert(import_idx + 2, "import { Badge } from '@/components/ui/badge';")
            
            content = '\n'.join(lines)

    # Now replace <div className="...glass-card..."> and its closing </div>
    # Using a simple stack based approach to find matching </div>
    
    tokens = re.split(r'(<div|</div)', content)
    out = []
    
    stack = []
    
    i = 0
    while i < len(tokens):
        token = tokens[i]
        if token == '<div':
            # Look ahead in the next text token to see if it has className="...glass-card..."
            next_text = tokens[i+1] if i+1 < len(tokens) else ""
            if 'glass-card' in next_text:
                # This is a card div!
                # Replace glass-card with p-6 (or whatever is there) + shadow-sm
                next_text = next_text.replace('glass-card', 'shadow-sm bg-card text-card-foreground')
                tokens[i+1] = next_text
                out.append('<Card')
                stack.append('Card')
            else:
                out.append('<div')
                stack.append('div')
        elif token == '</div':
            if stack:
                tag = stack.pop()
                out.append('</' + tag)
            else:
                out.append('</div')
        else:
            out.append(token)
        i += 1
        
    final_content = "".join(out)
    
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(final_content)
    print(f"Refactored {filepath}")

components = [
    'HotelResults.tsx',
    'AttractionsResults.tsx',
    'FoodResults.tsx',
    'TransportResults.tsx',
    'EventsResults.tsx',
    'WeatherInsights.tsx',
    'BudgetTracker.tsx',
    'RealTimeItinerary.tsx'
]

for comp in components:
    p = os.path.join('c:\\Users\\Admin\\Desktop\\travel\\travel_frontend\\src\\components', comp)
    if os.path.exists(p):
        refactor_file(p)

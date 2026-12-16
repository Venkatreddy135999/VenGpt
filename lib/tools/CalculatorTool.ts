import { AITool, ToolResult, UserRequest } from "./types";

const UNIT_CONVERSIONS: Array<{
  pattern: RegExp;
  labelFrom: string;
  labelTo: string;
  convert: (val: number) => number;
  formula: string;
}> = [
  { pattern: /(\d+(?:\.\d+)?)\s*(?:km|kilometers?|kilometres?)\s+(?:to|in|into)\s+(?:miles?|mi)\b/i, labelFrom: "km", labelTo: "miles", convert: (v) => v * 0.621371, formula: "km × 0.621371" },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:miles?|mi)\s+(?:to|in|into)\s+(?:km|kilometers?|kilometres?)\b/i, labelFrom: "miles", labelTo: "km", convert: (v) => v / 0.621371, formula: "miles ÷ 0.621371" },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:kg|kilograms?)\s+(?:to|in|into)\s+(?:lbs?|pounds?)\b/i, labelFrom: "kg", labelTo: "lbs", convert: (v) => v * 2.20462, formula: "kg × 2.20462" },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?)\s+(?:to|in|into)\s+(?:kg|kilograms?)\b/i, labelFrom: "lbs", labelTo: "kg", convert: (v) => v / 2.20462, formula: "lbs ÷ 2.20462" },
  { pattern: /(-?\d+(?:\.\d+)?)\s*(?:°?\s*c|celsius)\s+(?:to|in|into)\s+(?:°?\s*f|fahrenheit)\b/i, labelFrom: "°C", labelTo: "°F", convert: (v) => (v * 9) / 5 + 32, formula: "(°C × 9/5) + 32" },
  { pattern: /(-?\d+(?:\.\d+)?)\s*(?:°?\s*f|fahrenheit)\s+(?:to|in|into)\s+(?:°?\s*c|celsius)\b/i, labelFrom: "°F", labelTo: "°C", convert: (v) => ((v - 32) * 5) / 9, formula: "(°F − 32) × 5/9" },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:gb|gigabytes?)\s+(?:to|in|into)\s+(?:mb|megabytes?)\b/i, labelFrom: "GB", labelTo: "MB", convert: (v) => v * 1024, formula: "GB × 1,024" },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:mb|megabytes?)\s+(?:to|in|into)\s+(?:gb|gigabytes?)\b/i, labelFrom: "MB", labelTo: "GB", convert: (v) => v / 1024, formula: "MB ÷ 1,024" },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:cm|centimeters?)\s+(?:to|in|into)\s+(?:inch(?:es)?|in)\b/i, labelFrom: "cm", labelTo: "inches", convert: (v) => v / 2.54, formula: "cm ÷ 2.54" },
  { pattern: /(\d+(?:\.\d+)?)\s*(?:inch(?:es)?)\s+(?:to|in|into)\s+(?:cm|centimeters?)\b/i, labelFrom: "inches", labelTo: "cm", convert: (v) => v * 2.54, formula: "inches × 2.54" },
];

export class CalculatorTool implements AITool {
  getName(): string {
    return "CalculatorTool";
  }

  getDescription(): string {
    return "Evaluates arithmetic, scientific math expressions, percentages, and unit conversions.";
  }

  canHandle(request: UserRequest): boolean {
    const prompt = request.prompt.toLowerCase();
    if (UNIT_CONVERSIONS.some((u) => u.pattern.test(prompt))) return true;
    if (/\d+(?:\.\d+)?\s*%\s*of\s*\d+(?:\.\d+)?/i.test(prompt)) return true;
    if (/\b(?:sqrt|sin|cos|tan|log|abs)\s*\(/i.test(prompt)) return true;
    return (
      /(?:what\s+is\s+|calculate\s+|compute\s+|evaluate\s+)?(\b\d+(?:\.\d+)?\s*[\+\-\*\/\^\%×÷]\s*\d+(?:\.\d+)?)/i.test(prompt) ||
      (/^(calculate|solve|evaluate|compute)\b/i.test(prompt) && /\d/.test(prompt))
    );
  }

  async execute(request: UserRequest): Promise<ToolResult> {
    const prompt = request.prompt.trim();

    // 1. Unit conversions
    for (const unit of UNIT_CONVERSIONS) {
      const m = prompt.match(unit.pattern);
      if (m) {
        const inputVal = parseFloat(m[1]);
        const outVal = unit.convert(inputVal);
        const formatted = Number.isInteger(outVal)
          ? outVal.toLocaleString()
          : outVal.toFixed(4).replace(/\.?0+$/, "");
        return {
          type: "text",
          content:
            `### 📐 Unit Conversion\n\n` +
            `**${inputVal.toLocaleString()} ${unit.labelFrom} = ${formatted} ${unit.labelTo}**\n\n` +
            `*Formula:* \`${unit.formula}\``,
        };
      }
    }

    // 2. Percentage ("15% of 240")
    const pctMatch = prompt.match(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/i);
    if (pctMatch) {
      const pct = parseFloat(pctMatch[1]);
      const base = parseFloat(pctMatch[2]);
      const result = (pct / 100) * base;
      const formatted = Number.isInteger(result)
        ? result.toLocaleString()
        : result.toFixed(4).replace(/\.?0+$/, "");
      return {
        type: "text",
        content:
          `### 🧮 Percentage Result\n\n` +
          `**${pct}% of ${base.toLocaleString()} = ${formatted}**`,
      };
    }

    // 3. Standard arithmetic ("125 * 37")
    const mathMatch = prompt.match(/^\s*(?:what\s+is|calculate|compute|evaluate)?\s*(\d+(?:\.\d+)?)\s*([\+\-\*\/\^×÷])\s*(\d+(?:\.\d+)?)\s*\??\s*$/i);
    if (mathMatch) {
      const num1 = parseFloat(mathMatch[1]);
      const op = mathMatch[2];
      const num2 = parseFloat(mathMatch[3]);

      let result: number;
      let opSymbol = op;
      if (op === "*" || op === "×") {
        result = num1 * num2;
        opSymbol = "×";
      } else if (op === "/" || op === "÷") {
        result = num2 !== 0 ? num1 / num2 : NaN;
        opSymbol = "÷";
      } else if (op === "+") {
        result = num1 + num2;
      } else if (op === "-") {
        result = num1 - num2;
        opSymbol = "−";
      } else if (op === "^") {
        result = Math.pow(num1, num2);
      } else {
        result = num1 * num2;
      }

      const formattedResult = Number.isNaN(result)
        ? "Undefined (division by zero)"
        : Number.isInteger(result)
        ? result.toLocaleString()
        : result.toFixed(4).replace(/\.?0+$/, "");

      return {
        type: "text",
        content:
          `### 🧮 Calculation Result\n\n` +
          `**${num1.toLocaleString()} ${opSymbol} ${num2.toLocaleString()} = ${formattedResult}**`,
      };
    }

    // 4. Multi-term & scientific expression evaluator
    try {
      const expr = prompt
        .replace(/^(what\s+is|calculate|solve|evaluate|compute)\s*/i, "")
        .replace(/\?+$/, "")
        .replace(/×/g, "*")
        .replace(/÷/g, "/")
        .replace(/\^/g, "**")
        .replace(/\bsqrt\s*\(/gi, "Math.sqrt(")
        .replace(/\bsin\s*\(/gi, "Math.sin(")
        .replace(/\bcos\s*\(/gi, "Math.cos(")
        .replace(/\btan\s*\(/gi, "Math.tan(")
        .replace(/\blog\s*\(/gi, "Math.log10(")
        .replace(/\babs\s*\(/gi, "Math.abs(")
        .replace(/\bpi\b/gi, "Math.PI")
        .trim();

      const allowedCheck = expr.replace(/Math\.(sqrt|sin|cos|tan|log10|abs|PI)/g, "");
      if (expr && /^[0-9\+\-\*\/\(\)\.\s\*]+$/.test(allowedCheck)) {
        const evalFn = new Function(`"use strict"; return (${expr})`);
        const res = evalFn();
        if (typeof res === "number" && Number.isFinite(res)) {
          const formatted = Number.isInteger(res)
            ? res.toLocaleString()
            : res.toFixed(6).replace(/\.?0+$/, "");
          return {
            type: "text",
            content: `### 🧮 Result\n\n**${formatted}**`,
          };
        }
      }
    } catch {}

    return {
      type: "error",
      content: "I couldn't evaluate the mathematical expression. Please check the equation format.",
    };
  }
}

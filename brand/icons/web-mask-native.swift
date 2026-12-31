import SwiftUI
import CoreGraphics
import Foundation

func svg(_ radius: CGFloat) -> String {
    let p = RoundedRectangle(cornerRadius: radius, style: .continuous).path(in: CGRect(x:0,y:0,width:1024,height:1024)).cgPath
    var commands:[String]=[]
    func pt(_ p: CGPoint)->String { String(format:"%.7f %.7f",Double(p.x),Double(p.y)) }
    p.applyWithBlock { ep in
        let e=ep.pointee
        switch e.type {
        case .moveToPoint: commands.append("M "+pt(e.points[0]))
        case .addLineToPoint: commands.append("L "+pt(e.points[0]))
        case .addQuadCurveToPoint: commands.append("Q "+pt(e.points[0])+" "+pt(e.points[1]))
        case .addCurveToPoint: commands.append("C "+pt(e.points[0])+" "+pt(e.points[1])+" "+pt(e.points[2]))
        case .closeSubpath: commands.append("Z")
        @unknown default: fatalError("unknown path")
        }
    }
    return commands.joined(separator:" ")
}
print(svg(266))

import net.bytebuddy.jar.asm.*;
import java.io.*;
import java.util.*;
import java.util.jar.*;

/** android.jar 的方法沒有內容，不能執行：補上「回傳 0 / null」的空內容，測試時再用 Mockito 換掉。只留 android.* 。 */
public class FillStubs {
    public static void main(String[] a) throws Exception {
        try (JarFile in = new JarFile(a[0]); JarOutputStream out = new JarOutputStream(new BufferedOutputStream(new FileOutputStream(a[1])))) {
            for (JarEntry e : Collections.list(in.entries())) {
                if (!e.getName().startsWith("android/") || !e.getName().endsWith(".class")) continue;
                ClassReader r = new ClassReader(in.getInputStream(e)); String self = r.getClassName(); ClassWriter w = new ClassWriter(0);
                r.accept(new ClassVisitor(Opcodes.ASM9, w) {
                    @Override public AnnotationVisitor visitAnnotation(String d, boolean v) { return null; }   // 註解會指到 jar 裡沒有的類別
                    @Override public FieldVisitor visitField(int acc, String n, String d, String s, Object v) {
                        return new FieldVisitor(Opcodes.ASM9, super.visitField(acc, n, d, s, v)) { @Override public AnnotationVisitor visitAnnotation(String x, boolean y) { return null; } };
                    }
                    @Override public MethodVisitor visitMethod(int acc, String n, String d, String s, String[] x) {
                        MethodVisitor m = super.visitMethod(acc, n, d, s, x);
                        boolean empty = (acc & (Opcodes.ACC_ABSTRACT | Opcodes.ACC_NATIVE)) != 0;
                        return new MethodVisitor(Opcodes.ASM9, m) { boolean code;
                            @Override public AnnotationVisitor visitAnnotation(String x, boolean y) { return null; }
                            @Override public AnnotationVisitor visitParameterAnnotation(int i, String x, boolean y) { return null; }
                            @Override public void visitCode() { code = true; super.visitCode(); }
                            @Override public void visitEnd() {
                                if (!code && !empty) { Type t = Type.getReturnType(d); int so = t.getSort(); super.visitCode();
                                    if ((acc & Opcodes.ACC_STATIC) == 0 && so == Type.OBJECT && t.getInternalName().equals(self)) super.visitVarInsn(Opcodes.ALOAD, 0);   // setXxx() 這類回傳自己
                                    else if (so != Type.VOID) super.visitInsn(so == Type.LONG ? Opcodes.LCONST_0 : so == Type.DOUBLE ? Opcodes.DCONST_0 : so == Type.FLOAT ? Opcodes.FCONST_0 : so >= Type.ARRAY ? Opcodes.ACONST_NULL : Opcodes.ICONST_0);
                                    super.visitInsn(t.getOpcode(Opcodes.IRETURN)); super.visitMaxs(2, Type.getArgumentsAndReturnSizes(d) >> 2); }
                                super.visitEnd(); } };
                    }
                }, 0);
                out.putNextEntry(new JarEntry(e.getName())); out.write(w.toByteArray()); out.closeEntry();
            }
        }
    }
}
